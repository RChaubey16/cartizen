import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import { AppConfig } from '../../config/app-config.js';
import type {
  PaymentProvider,
  PaymentWebhook,
  PaymentWebhookAction,
  ProviderOrderRequest,
} from './payment-provider.js';

const API_URL = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 10_000;

const CreatedSchema = z.object({ id: z.string().min(1) });
const PaymentListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      amount: z.number().int(),
      currency: z.string(),
      status: z.string(),
    }),
  ),
});

const PaymentEntitySchema = z.object({
  id: z.string(),
  order_id: z.string().nullish(),
  amount: z.number().int(),
  currency: z.string(),
  amount_refunded: z.number().int().nullish(),
});

/** Only the fields we use; the rest of the payload holds personal data we don't want. */
const WebhookSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: PaymentEntitySchema }).optional(),
    refund: z.object({ entity: z.object({ payment_id: z.string() }) }).optional(),
  }),
});

/**
 * Razorpay adapter (test mode only: live keys are refused by the configuration).
 * See docs/PAYMENTS.md for the dashboard setup it relies on.
 */
@Injectable()
export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay';
  readonly enabled: boolean;
  readonly publicKey: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(config: AppConfig) {
    const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET } = config.env;
    this.enabled = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET && RAZORPAY_WEBHOOK_SECRET);
    this.publicKey = RAZORPAY_KEY_ID ?? '';
    this.keySecret = RAZORPAY_KEY_SECRET ?? '';
    this.webhookSecret = RAZORPAY_WEBHOOK_SECRET ?? '';
  }

  /**
   * Creates a Razorpay order, which groups the customer's payment attempts.
   *
   * @param request - The amount, currency and our order number.
   * @returns The Razorpay order id.
   */
  async createOrder({ amountMinor, currency, orderNumber }: ProviderOrderRequest): Promise<string> {
    return this.created('POST', '/orders', {
      amount: amountMinor,
      currency,
      // Razorpay rejects a repeated receipt, so a retry after a timeout needs a new one.
      receipt: randomUUID(),
      notes: { orderNumber },
    });
  }

  /**
   * Refunds a payment in full.
   *
   * @param providerPaymentId - The Razorpay payment id.
   * @param idempotencyKey - Makes retries safe; at least 10 letters, digits, - or _.
   * @returns The Razorpay refund id.
   */
  refund(providerPaymentId: string, idempotencyKey: string): Promise<string> {
    return this.created(
      'POST',
      `/payments/${encodeURIComponent(providerPaymentId)}/refund`,
      {},
      { 'x-refund-idempotency': idempotencyKey },
    );
  }

  /**
   * Asks Razorpay whether any attempt to pay a Razorpay order was captured.
   *
   * @param providerReference - The Razorpay order id.
   * @returns The captured payment, or null.
   */
  async findCapture(
    providerReference: string,
  ): Promise<Extract<PaymentWebhookAction, { kind: 'captured' }> | null> {
    const { items } = PaymentListSchema.parse(
      await this.request('GET', `/orders/${encodeURIComponent(providerReference)}/payments`),
    );
    const captured = items.find((item) => item.status === 'captured');
    return captured
      ? {
          kind: 'captured',
          providerReference,
          providerPaymentId: captured.id,
          amountMinor: captured.amount,
          currency: captured.currency,
        }
      : null;
  }

  /**
   * Verifies a webhook's HMAC-SHA256 signature in constant time and reads the event.
   * Throws UNAUTHORIZED when the signature is missing or wrong, and VALIDATION_FAILED
   * when a signed body isn't a Razorpay event.
   *
   * @param rawBody - The exact bytes that were received.
   * @param headers - The request headers.
   * @returns The event and what it means to us.
   */
  verifyWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): PaymentWebhook {
    const signature = headers['x-razorpay-signature'];
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest();
    const actual = Buffer.from(typeof signature === 'string' ? signature : '', 'hex');
    if (!this.enabled || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw AppException.unauthorized('Invalid webhook signature');
    }

    const parsed = WebhookSchema.safeParse(JSON.parse(rawBody.toString('utf8')));
    if (!parsed.success) {
      throw AppException.validation([{ message: 'Unexpected webhook payload' }]);
    }
    const eventId = headers['x-razorpay-event-id'];
    return {
      // The header isn't covered by the signature; handling is safe to repeat regardless.
      eventId:
        typeof eventId === 'string' && eventId
          ? eventId.slice(0, 200)
          : createHash('sha256').update(rawBody).digest('hex'),
      type: parsed.data.event,
      action: toAction(parsed.data),
    };
  }

  /**
   * Creates something at Razorpay. Throws like request.
   *
   * @param method - The HTTP method.
   * @param path - The path under /v1.
   * @param body - The JSON body.
   * @param headers - Extra headers.
   * @returns The id of the created resource.
   */
  private async created(
    method: 'POST',
    path: string,
    body: Record<string, unknown>,
    headers: Record<string, string> = {},
  ): Promise<string> {
    const answer = await this.request(method, path, body, headers);
    try {
      return CreatedSchema.parse(answer).id;
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  /**
   * Calls the Razorpay API. Throws SERVICE_UNAVAILABLE when it can't be reached or
   * refuses the request; the underlying reason is kept as the error's cause.
   *
   * @param method - The HTTP method.
   * @param path - The path under /v1.
   * @param body - The JSON body, for writes.
   * @param headers - Extra headers.
   * @returns The parsed answer.
   */
  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
    headers: Record<string, string> = {},
  ): Promise<unknown> {
    try {
      const response = await fetch(API_URL + path, {
        method,
        headers: {
          authorization: `Basic ${Buffer.from(`${this.publicKey}:${this.keySecret}`).toString('base64')}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`Razorpay answered ${response.status}: ${text.slice(0, 500)}`);
      }
      return JSON.parse(text) as unknown;
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  /**
   * Wraps a failed call in the error customers may see.
   *
   * @param error - The real reason, kept as the cause for the log.
   * @returns SERVICE_UNAVAILABLE.
   */
  private unavailable(error: unknown): AppException {
    {
      const unavailable = AppException.unavailable(
        'The payment provider is not available right now. Please try again.',
      );
      unavailable.cause = error;
      return unavailable;
    }
  }
}

/**
 * Translates a Razorpay event into what it means to us. Events we have no use for,
 * including failed attempts (the customer can try again), are ignored.
 *
 * @param webhook - The parsed event.
 * @returns The action to take.
 */
function toAction({ event, payload }: z.infer<typeof WebhookSchema>): PaymentWebhookAction {
  const payment = payload.payment?.entity;
  if (event === 'payment.captured' && payment?.order_id) {
    return {
      kind: 'captured',
      providerReference: payment.order_id,
      providerPaymentId: payment.id,
      amountMinor: payment.amount,
      currency: payment.currency,
    };
  }
  if (event === 'refund.processed' && payment) {
    return {
      kind: 'refunded',
      providerPaymentId: payment.id,
      refundedMinor: payment.amount_refunded ?? 0,
    };
  }
  if (event === 'refund.failed' && payload.refund) {
    return { kind: 'refund_failed', providerPaymentId: payload.refund.entity.payment_id };
  }
  return { kind: 'ignored' };
}
