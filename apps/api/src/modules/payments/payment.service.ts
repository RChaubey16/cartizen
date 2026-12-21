import { Inject, Injectable } from '@nestjs/common';
import type {
  AdminOrderPaymentResponse,
  OrderPaymentResponse,
  PaymentSession,
} from '@cartizen/contracts';
import { type Payment, Prisma } from '@cartizen/database';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppException } from '../../common/errors/app.exception.js';
import { AlertService } from '../../infrastructure/alerts/alert.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { OrderService } from '../orders/order.service.js';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
  type PaymentWebhook,
  type PaymentWebhookAction,
} from './payment-provider.js';

/** What was done with a webhook; stored with the event. */
export type WebhookOutcome =
  | 'ORDER_PAID'
  | 'REFUND_QUEUED'
  | 'ORDER_REFUNDED'
  | 'IGNORED'
  | 'UNKNOWN_PAYMENT'
  | 'AMOUNT_MISMATCH'
  | 'EXTRA_PAYMENT'
  | 'REFUND_FAILED';

/** Outcomes where money and our records disagree, so a person must look. */
const NEEDS_ATTENTION = new Set<WebhookOutcome>([
  'AMOUNT_MISMATCH',
  'EXTRA_PAYMENT',
  'REFUND_FAILED',
]);

/** How long a started payment is looked up at the provider when its webhook doesn't come. */
const RECONCILE_FOR_DAYS = 3;

/** The smallest amount the provider accepts, in minor units. */
const MIN_AMOUNT_MINOR = 100;

/**
 * Online payment for orders. The provider's webhook is the only thing that marks an order
 * paid. Network calls to the provider never happen inside a database transaction.
 */
@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrderService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly alerts: AlertService,
    @InjectPinoLogger(PaymentService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Prepares payment for one of the customer's unpaid orders. Repeating the call returns
   * the same payment. Throws NOT_FOUND for orders the customer doesn't own, CONFLICT when
   * the order isn't waiting for payment, and SERVICE_UNAVAILABLE when the provider is down
   * or not configured.
   *
   * @param userId - The customer.
   * @param orderId - The order to pay.
   * @returns What the browser needs to open the provider's payment window.
   */
  async startPayment(userId: string, orderId: string): Promise<PaymentSession> {
    const order = await this.orders.getForCustomer(userId, orderId);
    if (order.status !== 'PENDING_PAYMENT') {
      throw AppException.conflict(`This order is ${order.status} and can't be paid`);
    }
    if (order.expiresAt && Date.parse(order.expiresAt) <= Date.now()) {
      throw AppException.conflict('The time to pay for this order has run out');
    }
    if (order.total.amount < MIN_AMOUNT_MINOR) {
      throw AppException.conflict('This total is too small to pay online');
    }
    if (!this.provider.enabled) {
      throw AppException.unavailable('Online payment is not available');
    }

    let payment = await this.prisma.payment.findUnique({ where: { orderId } });
    if (!payment) {
      const providerReference = await this.createProviderOrder(
        order.total.amount,
        order.total.currency,
        order.orderNumber,
      );
      payment = await this.savePayment({
        orderId,
        provider: this.provider.name,
        providerReference,
        amountMinor: order.total.amount,
        currency: order.total.currency,
      });
    }
    return {
      paymentId: payment.id,
      provider: this.provider.name,
      keyId: this.provider.publicKey,
      providerOrderId: payment.providerReference,
      amount: { amount: payment.amountMinor, currency: payment.currency },
      expiresAt: order.expiresAt,
    };
  }

  /**
   * Tells a customer how the payment of one of their orders stands, including a refund of a
   * payment that came too late. Throws NOT_FOUND for orders the customer doesn't own.
   *
   * @param userId - The customer.
   * @param orderId - The order.
   * @returns The payment, or null when paying hasn't started.
   */
  async getForCustomer(userId: string, orderId: string): Promise<OrderPaymentResponse> {
    await this.orders.getForCustomer(userId, orderId);
    const row = await this.prisma.payment.findUnique({ where: { orderId } });
    return { payment: row && toOrderPayment(row) };
  }

  /**
   * Fetches any order's payment with the provider's ids. Throws NOT_FOUND for unknown orders.
   *
   * @param orderId - The order.
   * @returns The payment, or null when paying hasn't started.
   */
  async getForAdmin(orderId: string): Promise<AdminOrderPaymentResponse> {
    await this.orders.getForAdmin(orderId);
    const row = await this.prisma.payment.findUnique({ where: { orderId } });
    return {
      payment: row && {
        ...toOrderPayment(row),
        provider: row.provider,
        providerOrderId: row.providerReference,
        providerPaymentId: row.providerPaymentId,
        providerRefundId: row.providerRefundId,
      },
    };
  }

  /**
   * Processes a verified webhook exactly once: the event record, the payment and the order
   * change commit together, and a redelivered event is skipped. If anything fails, nothing
   * is stored and the error makes the provider deliver the event again.
   *
   * @param webhook - The verified event.
   * @returns What was done, or DUPLICATE for an event already processed.
   */
  async handleWebhook(webhook: PaymentWebhook): Promise<WebhookOutcome | 'DUPLICATE'> {
    const { eventId, type, action } = webhook;
    const result = await this.prisma.$transaction(async (tx) => {
      // A concurrent delivery of the same event waits here until the first one commits.
      const event = { provider: this.provider.name, providerEventId: eventId };
      const { count } = await tx.paymentEvent.createMany({
        data: [{ ...event, type, outcome: 'IGNORED' }],
        skipDuplicates: true,
      });
      if (count === 0) return { outcome: 'DUPLICATE' as const, paymentId: null };

      const applied = await this.applyAction(tx, action);
      await tx.paymentEvent.update({
        where: { provider_providerEventId: event },
        data: applied,
      });
      return applied;
    });

    const line = { event: 'payment.webhook', eventId, type, ...result };
    if (result.outcome !== 'DUPLICATE' && NEEDS_ATTENTION.has(result.outcome)) {
      this.logger.error(line, 'Payment needs manual attention');
      await this.alerts.send('Payment needs manual attention', {
        outcome: result.outcome,
        eventType: type,
        paymentId: result.paymentId,
      });
    } else {
      this.logger.info(line, 'Payment webhook processed');
    }
    return result.outcome;
  }

  /**
   * Catches payments whose webhook never arrived, by asking the provider about payments that
   * were started but not captured. Each payment is asked about at growing intervals (after
   * 5, 10, 20, 40 minutes and so on) for three days; touching it moves the next check, also
   * for other instances. A capture found this way is handled exactly like its webhook, so a
   * webhook arriving later changes nothing.
   *
   * @param limit - The most payments to check in one run.
   * @returns How many captured payments were found.
   */
  async reconcile(limit = 20): Promise<number> {
    if (!this.provider.enabled) return 0;
    const due = await this.prisma.$queryRaw<{ id: string; providerReference: string }[]>`
      SELECT id, provider_reference AS "providerReference" FROM payments
      WHERE status = 'CREATED'
        AND created_at > now() - make_interval(days => ${RECONCILE_FOR_DAYS})
        AND updated_at < now() - greatest(interval '5 minutes', updated_at - created_at)
      ORDER BY updated_at
      LIMIT ${limit}`;
    let found = 0;
    for (const { id, providerReference } of due) {
      const { count } = await this.prisma.payment.updateMany({
        where: { id, status: 'CREATED' },
        data: { updatedAt: new Date() },
      });
      if (count === 0) continue; // a webhook or another instance got there first
      try {
        const capture = await this.provider.findCapture(providerReference);
        if (!capture) continue;
        const outcome = await this.handleWebhook({
          eventId: `reconcile:${capture.providerPaymentId}`,
          type: 'reconciliation',
          action: capture,
        });
        this.logger.warn({ paymentId: id, outcome }, 'Found a payment whose webhook never came');
        found += 1;
      } catch (error) {
        this.logger.error({ err: error, paymentId: id }, 'Could not check a payment');
      }
    }
    return found;
  }

  /**
   * Refunds payments that arrived after their order was cancelled or expired. A failed
   * refund is logged and tried again on the next run; the idempotency key makes that safe,
   * also when several instances run at once.
   *
   * @param limit - The most refunds in one run.
   * @returns How many payments were refunded.
   */
  async refundPending(limit = 20): Promise<number> {
    if (!this.provider.enabled) return 0;
    const payments = await this.prisma.payment.findMany({
      where: { status: 'REFUND_PENDING' },
      // A failing refund moves to the back, so it can't block the others.
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    let refunded = 0;
    for (const { id, providerPaymentId } of payments) {
      if (!providerPaymentId) continue; // excluded by a database CHECK
      try {
        const providerRefundId = await this.provider.refund(providerPaymentId, id);
        const { count } = await this.prisma.payment.updateMany({
          where: { id, status: 'REFUND_PENDING' },
          data: { status: 'REFUNDED', providerRefundId },
        });
        refunded += count;
      } catch (error) {
        this.logger.error({ err: error, paymentId: id }, 'Refund failed; will retry');
        await this.prisma.payment.updateMany({
          where: { id, status: 'REFUND_PENDING' },
          data: { updatedAt: new Date() },
        });
      }
    }
    return refunded;
  }

  /**
   * Registers the amount with the provider, logging the real reason when that fails.
   *
   * @param amountMinor - The order total in minor units.
   * @param currency - Its currency.
   * @param orderNumber - Our order number.
   * @returns The provider's order id.
   */
  private async createProviderOrder(
    amountMinor: number,
    currency: string,
    orderNumber: string,
  ): Promise<string> {
    try {
      return await this.provider.createOrder({ amountMinor, currency, orderNumber });
    } catch (error) {
      this.logger.error({ err: error, orderNumber }, 'Could not create the provider order');
      throw error;
    }
  }

  /**
   * Stores a new payment. When a concurrent request stored one first, that one wins; the
   * provider order made here is never shown to anyone, so it can't be paid.
   *
   * @param data - The payment to store.
   * @returns The order's payment.
   */
  private async savePayment(data: Prisma.PaymentUncheckedCreateInput): Promise<Payment> {
    await this.prisma.payment.createMany({ data: [data], skipDuplicates: true });
    return this.prisma.payment.findUniqueOrThrow({ where: { orderId: data.orderId } });
  }

  /**
   * Applies a webhook to its payment and order, under the payment's row lock.
   *
   * @param tx - The open transaction.
   * @param action - What the event means.
   * @returns The outcome and the payment it was about, if known.
   */
  private async applyAction(
    tx: Prisma.TransactionClient,
    action: PaymentWebhookAction,
  ): Promise<{ outcome: WebhookOutcome; paymentId: string | null }> {
    if (action.kind === 'ignored') return { outcome: 'IGNORED', paymentId: null };

    const where =
      action.kind === 'captured'
        ? { providerReference: action.providerReference }
        : { providerPaymentId: action.providerPaymentId };
    const found = await tx.payment.findUnique({ where, select: { id: true } });
    if (!found) return { outcome: 'UNKNOWN_PAYMENT', paymentId: null };
    await tx.$queryRaw`SELECT id FROM payments WHERE id = ${found.id}::uuid FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: found.id } });

    const outcome =
      action.kind === 'captured'
        ? await this.applyCapture(tx, payment, action)
        : action.kind === 'refunded'
          ? await this.applyRefund(tx, payment, action.refundedMinor)
          : 'REFUND_FAILED';
    return { outcome, paymentId: payment.id };
  }

  /**
   * Records captured money and marks the order paid. When the order can no longer be paid
   * (cancelled or expired, its stock already released), the payment is queued for a refund.
   *
   * @param tx - The open transaction.
   * @param payment - The locked payment.
   * @param captured - What the provider captured.
   * @returns The outcome.
   */
  private async applyCapture(
    tx: Prisma.TransactionClient,
    payment: Payment,
    captured: Extract<PaymentWebhookAction, { kind: 'captured' }>,
  ): Promise<WebhookOutcome> {
    if (payment.status !== 'CREATED') {
      return payment.providerPaymentId === captured.providerPaymentId ? 'IGNORED' : 'EXTRA_PAYMENT';
    }
    if (payment.amountMinor !== captured.amountMinor || payment.currency !== captured.currency) {
      return 'AMOUNT_MISMATCH';
    }
    const paid = await this.orders.applyPayment(tx, payment.orderId, 'PAID');
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: paid ? 'CAPTURED' : 'REFUND_PENDING',
        providerPaymentId: captured.providerPaymentId,
      },
    });
    return paid ? 'ORDER_PAID' : 'REFUND_QUEUED';
  }

  /**
   * Records a refund made in the provider's dashboard. Only a full refund changes the
   * order; partial refunds and our own automatic refunds need no change.
   *
   * @param tx - The open transaction.
   * @param payment - The locked payment.
   * @param refundedMinor - The total refunded so far, in minor units.
   * @returns The outcome.
   */
  private async applyRefund(
    tx: Prisma.TransactionClient,
    payment: Payment,
    refundedMinor: number,
  ): Promise<WebhookOutcome> {
    if (payment.status === 'REFUNDED' || refundedMinor < payment.amountMinor) return 'IGNORED';
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } });
    const changed = await this.orders.applyPayment(tx, payment.orderId, 'REFUNDED');
    return changed ? 'ORDER_REFUNDED' : 'IGNORED';
  }
}

/**
 * Maps a payment row to what its customer may see. Leaves out the provider's ids.
 *
 * @param row - The payment row.
 * @returns The payment's status and amount.
 */
function toOrderPayment(row: Payment): NonNullable<OrderPaymentResponse['payment']> {
  return {
    status: row.status,
    amount: { amount: row.amountMinor, currency: row.currency },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
