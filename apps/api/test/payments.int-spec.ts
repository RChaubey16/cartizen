import { createHmac, randomUUID } from 'node:crypto';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { OrderService } from '../src/modules/orders/order.service.js';
import { PaymentService } from '../src/modules/payments/payment.service.js';
import { registerAdmin } from './helpers/auth.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase } from './helpers/database.js';
import { createShopper, placeOrder, type Shopper } from './helpers/shop.js';

const WEBHOOK_SECRET = 'integration-webhook-secret';
const ALERT_URL = 'https://alerts.example.com/hook';

describe('Payments API (integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let shopper: Shopper;
  let variantId: string;
  let providerCalls: { url: string; headers: Record<string, string>; body: unknown }[];
  let providerStatus: number;
  /** What the provider says was paid for each of its orders. */
  let providerPayments: Map<string, Record<string, unknown>[]>;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp({
      RAZORPAY_KEY_ID: 'rzp_test_integration',
      RAZORPAY_KEY_SECRET: 'integration-key-secret',
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      ALERT_WEBHOOK_URL: ALERT_URL,
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    providerCalls = [];
    providerStatus = 200;
    providerPayments = new Map();
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      providerCalls.push({
        url: String(url),
        headers: init!.headers as Record<string, string>,
        body: init!.body === undefined ? undefined : JSON.parse(String(init!.body)),
      });
      const listed = /\/orders\/([^/]+)\/payments$/.exec(String(url));
      if (listed) {
        const items = providerPayments.get(decodeURIComponent(listed[1]!)) ?? [];
        return new Response(JSON.stringify({ items }), { status: providerStatus });
      }
      const prefix = String(url).endsWith('/refund') ? 'rfnd' : 'order';
      return new Response(JSON.stringify({ id: `${prefix}_${randomUUID()}` }), {
        status: providerStatus,
      });
    });
    const category = await createCategory(prisma, { name: 'Shoes' });
    const shoe = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Trail Runner',
      variants: [{ sku: 'TR-9', priceMinor: 499_900, stock: 5 }],
    });
    variantId = shoe.variants[0]!.id;
    shopper = await createShopper(app);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const pay = (orderId: string, headers = shopper.session.headers) =>
    app.inject({ method: 'POST', url: `/api/v1/orders/${orderId}/payment`, headers });
  const getPayment = (orderId: string, headers = shopper.session.headers, prefix = '') =>
    app.inject({ method: 'GET', url: `/api/v1${prefix}/orders/${orderId}/payment`, headers });
  const orderStatus = async (id: string) =>
    (await prisma.order.findUniqueOrThrow({ where: { id } })).status;
  const stock = async () =>
    (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).availableQuantity;

  /** Sends a webhook signed like Razorpay does. */
  const webhook = (
    event: string,
    payment: Record<string, unknown>,
    { eventId = randomUUID() as string, secret = WEBHOOK_SECRET, extra = {} } = {},
  ) => {
    const body = JSON.stringify({
      entity: 'event',
      event,
      payload: {
        payment: { entity: { currency: 'INR', amount: 499_900, amount_refunded: 0, ...payment } },
        ...extra,
      },
    });
    return app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': createHmac('sha256', secret).update(body).digest('hex'),
        'x-razorpay-event-id': eventId,
      },
      payload: body,
    });
  };

  /** Places an order and starts its payment. */
  const orderWithPayment = async () => {
    const order = await placeOrder(app, shopper, variantId);
    const session = (await pay(order.id)).json();
    return { order, providerOrderId: session.providerOrderId as string };
  };

  describe('starting a payment', () => {
    it('returns what the payment window needs, and the same payment when repeated', async () => {
      const order = await placeOrder(app, shopper, variantId);
      const first = await pay(order.id);
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({
        paymentId: expect.any(String),
        provider: 'razorpay',
        keyId: 'rzp_test_integration',
        providerOrderId: expect.stringMatching(/^order_/),
        amount: { amount: 499_900, currency: 'INR' },
        expiresAt: order.expiresAt,
      });
      expect(first.body).not.toContain('integration-key-secret');
      expect((await pay(order.id)).json()).toEqual(first.json());
      expect(providerCalls).toHaveLength(1);
      expect(providerCalls[0]!.body).toMatchObject({
        amount: 499_900,
        currency: 'INR',
        notes: { orderNumber: order.orderNumber },
      });
    });

    it('gives concurrent requests the same payment', async () => {
      const order = await placeOrder(app, shopper, variantId);
      const responses = await Promise.all([1, 2, 3, 4].map(() => pay(order.id)));
      expect(new Set(responses.map((r) => r.json().providerOrderId)).size).toBe(1);
      expect(await prisma.payment.count()).toBe(1);
    });

    it('refuses other customers’ orders and orders not waiting for payment', async () => {
      const order = await placeOrder(app, shopper, variantId);
      const other = await createShopper(app);
      expect((await pay(order.id, other.session.headers)).statusCode).toBe(404);
      await prisma.order.update({
        where: { id: order.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect((await pay(order.id)).statusCode).toBe(409);
      await app.get(OrderService).expireStale();
      expect((await pay(order.id)).statusCode).toBe(409);
      expect(providerCalls).toHaveLength(0);
    });

    it('answers 503 when the provider fails, and works when tried again', async () => {
      const order = await placeOrder(app, shopper, variantId);
      providerStatus = 500;
      const failed = await pay(order.id);
      expect(failed.statusCode).toBe(503);
      expect(failed.json().error.code).toBe('SERVICE_UNAVAILABLE');
      expect(await prisma.payment.count()).toBe(0);
      providerStatus = 200;
      expect((await pay(order.id)).statusCode).toBe(200);
    });
  });

  it('shows the payment to its customer, and the provider ids to admins only', async () => {
    const order = await placeOrder(app, shopper, variantId);
    expect((await getPayment(order.id)).json()).toEqual({ payment: null });
    const { providerOrderId } = (await pay(order.id)).json();
    await webhook('payment.captured', { id: 'pay_1', order_id: providerOrderId });

    const own = await getPayment(order.id);
    expect(own.json().payment).toMatchObject({ status: 'CAPTURED', amount: { amount: 499_900 } });
    expect(own.body).not.toMatch(/pay_1|order_/);
    const other = await createShopper(app);
    expect((await getPayment(order.id, other.session.headers)).statusCode).toBe(404);
    expect((await getPayment(order.id, other.session.headers, '/admin')).statusCode).toBe(403);

    const admin = await registerAdmin(app, prisma);
    expect((await getPayment(order.id, admin.headers, '/admin')).json().payment).toMatchObject({
      provider: 'razorpay',
      providerOrderId,
      providerPaymentId: 'pay_1',
      providerRefundId: null,
    });
  });

  describe('webhooks', () => {
    it('marks the order paid', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      const response = await webhook('payment.captured', {
        id: 'pay_1',
        order_id: providerOrderId,
      });
      expect(response.statusCode).toBe(200);

      const detail = (
        await app.inject({
          method: 'GET',
          url: `/api/v1/orders/${order.id}`,
          headers: shopper.session.headers,
        })
      ).json();
      expect(detail).toMatchObject({ status: 'PAID', expiresAt: null });
      expect(detail.paidAt).not.toBeNull();
      expect(detail.events.at(-1)).toMatchObject({ toStatus: 'PAID', reason: 'Payment received' });
      expect(await prisma.payment.findFirstOrThrow()).toMatchObject({
        status: 'CAPTURED',
        providerPaymentId: 'pay_1',
      });
      expect(await stock()).toBe(4);
    });

    it('rejects forged webhooks', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      const forged = await webhook(
        'payment.captured',
        { id: 'pay_1', order_id: providerOrderId },
        { secret: 'not-the-webhook-secret' },
      );
      expect(forged.statusCode).toBe(401);
      expect(await orderStatus(order.id)).toBe('PENDING_PAYMENT');
      expect(await prisma.paymentEvent.count()).toBe(0);
    });

    it('keeps the body size limit', async () => {
      const response = await webhook('payment.captured', { notes: 'x'.repeat(1_100_000) });
      expect(response.statusCode).toBe(413);
    });

    it('processes a redelivered event once, also when deliveries overlap', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      const payment = { id: 'pay_1', order_id: providerOrderId };
      const send = () => webhook('payment.captured', payment, { eventId: 'evt_same' });
      const responses = await Promise.all([send(), send(), send(), send()]);
      expect(responses.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
      await send();
      expect(await prisma.paymentEvent.count()).toBe(1);
      expect(
        await prisma.orderEvent.count({ where: { orderId: order.id, toStatus: 'PAID' } }),
      ).toBe(1);

      // The event id isn't signed, so a replay with a new id must change nothing either.
      await webhook('payment.captured', payment, { eventId: 'evt_other' });
      expect(await orderStatus(order.id)).toBe('PAID');
      expect(
        await prisma.paymentEvent.findFirstOrThrow({ where: { providerEventId: 'evt_other' } }),
      ).toMatchObject({ outcome: 'IGNORED' });
    });

    it('lets the provider retry when processing fails', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      const payment = { id: 'pay_1', order_id: providerOrderId };
      jest.spyOn(app.get(OrderService), 'applyPayment').mockRejectedValueOnce(new Error('db down'));
      const failed = await webhook('payment.captured', payment, { eventId: 'evt_1' });
      expect(failed.statusCode).toBe(500);
      expect(await prisma.paymentEvent.count()).toBe(0);
      await webhook('payment.captured', payment, { eventId: 'evt_1' });
      expect(await orderStatus(order.id)).toBe('PAID');
    });

    it('does not accept a different amount, and keeps failed attempts payable', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      await webhook('payment.failed', { id: 'pay_0', order_id: providerOrderId });
      await webhook('payment.captured', { id: 'pay_1', order_id: providerOrderId, amount: 100 });
      expect(await orderStatus(order.id)).toBe('PENDING_PAYMENT');
      expect(await prisma.paymentEvent.count({ where: { outcome: 'AMOUNT_MISMATCH' } })).toBe(1);
      await webhook('payment.captured', { id: 'pay_2', order_id: providerOrderId });
      expect(await orderStatus(order.id)).toBe('PAID');
    });

    it('alerts a person when the amount is wrong', async () => {
      const { providerOrderId } = await orderWithPayment();
      providerCalls = [];
      await webhook('payment.captured', { id: 'pay_1', order_id: providerOrderId, amount: 1 });
      const alert = providerCalls.find((call) => call.url === ALERT_URL);
      expect(alert?.body).toMatchObject({
        text: expect.stringContaining('Payment needs manual attention\noutcome: AMOUNT_MISMATCH'),
      });
    });

    it('acknowledges payments it does not know', async () => {
      const response = await webhook('payment.captured', { id: 'pay_x', order_id: 'order_x' });
      expect(response.statusCode).toBe(200);
      expect(await prisma.paymentEvent.findFirstOrThrow()).toMatchObject({
        outcome: 'UNKNOWN_PAYMENT',
      });
    });

    it('marks the order refunded after a full dashboard refund only', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      const payment = { id: 'pay_1', order_id: providerOrderId };
      await webhook('payment.captured', payment);
      await webhook('refund.processed', { ...payment, amount_refunded: 100 });
      expect(await orderStatus(order.id)).toBe('PAID');
      await webhook('refund.processed', { ...payment, amount_refunded: 499_900 });
      expect(await orderStatus(order.id)).toBe('REFUNDED');
      expect(await stock()).toBe(4); // refunds never restock
    });
  });

  describe('when a webhook never comes', () => {
    /** Makes a payment look as if it was started some minutes ago and last checked then. */
    const age = (minutes: number) => {
      const at = new Date(Date.now() - minutes * 60_000);
      return prisma.payment.updateMany({ data: { createdAt: at, updatedAt: at } });
    };
    const reconcile = () => app.get(PaymentService).reconcile();

    it('finds the capture at the provider and marks the order paid, once', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      providerPayments.set(providerOrderId, [
        { id: 'pay_failed', amount: 499_900, currency: 'INR', status: 'failed' },
        { id: 'pay_1', amount: 499_900, currency: 'INR', status: 'captured' },
      ]);
      expect(await reconcile()).toBe(0); // too soon: the webhook may still come
      await age(6);
      expect(await reconcile()).toBe(1);
      expect(await orderStatus(order.id)).toBe('PAID');
      expect(await prisma.payment.findFirstOrThrow()).toMatchObject({
        status: 'CAPTURED',
        providerPaymentId: 'pay_1',
      });

      // The webhook arrives after all, and changes nothing.
      const late = await webhook('payment.captured', { id: 'pay_1', order_id: providerOrderId });
      expect(late.statusCode).toBe(200);
      expect(await prisma.paymentEvent.findMany({ orderBy: { createdAt: 'asc' } })).toEqual([
        expect.objectContaining({ type: 'reconciliation', outcome: 'ORDER_PAID' }),
        expect.objectContaining({ type: 'payment.captured', outcome: 'IGNORED' }),
      ]);
    });

    it('asks less often as time passes, and stops after three days', async () => {
      const { providerOrderId } = await orderWithPayment();
      const asked = () =>
        providerCalls.filter((call) => call.url.endsWith(`/${providerOrderId}/payments`)).length;
      await age(6);
      await reconcile();
      expect(asked()).toBe(1);
      await reconcile();
      expect(asked()).toBe(1); // checked a moment ago

      // Created an hour ago and checked 20 minutes ago: the next check is 40 minutes later.
      await prisma.payment.updateMany({
        data: {
          createdAt: new Date(Date.now() - 60 * 60_000),
          updatedAt: new Date(Date.now() - 20 * 60_000),
        },
      });
      await reconcile();
      expect(asked()).toBe(1);

      await age(4 * 24 * 60);
      await reconcile();
      expect(asked()).toBe(1);
    });

    it('refunds when the order expired before the payment was found', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      await prisma.order.update({
        where: { id: order.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await app.get(OrderService).expireStale();
      providerPayments.set(providerOrderId, [
        { id: 'pay_1', amount: 499_900, currency: 'INR', status: 'captured' },
      ]);
      await age(45);
      expect(await reconcile()).toBe(1);
      expect(await orderStatus(order.id)).toBe('EXPIRED');
      expect((await prisma.payment.findFirstOrThrow()).status).toBe('REFUND_PENDING');
    });

    it('keeps going when the provider fails', async () => {
      await orderWithPayment();
      await age(6);
      providerStatus = 500;
      expect(await reconcile()).toBe(0);
      expect((await prisma.payment.findFirstOrThrow()).status).toBe('CREATED');
    });
  });

  describe('paying too late', () => {
    it('refunds a payment for an expired order, once, retrying failures', async () => {
      const { order, providerOrderId } = await orderWithPayment();
      await prisma.order.update({
        where: { id: order.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect(await app.get(OrderService).expireStale()).toBe(1);
      expect(await stock()).toBe(5);

      await webhook('payment.captured', { id: 'pay_1', order_id: providerOrderId });
      expect(await orderStatus(order.id)).toBe('EXPIRED');
      const payment = await prisma.payment.findFirstOrThrow();
      expect(payment.status).toBe('REFUND_PENDING');
      expect((await getPayment(order.id)).json().payment.status).toBe('REFUND_PENDING');

      providerCalls = [];
      providerStatus = 500;
      expect(await app.get(PaymentService).refundPending()).toBe(0);
      providerStatus = 200;
      expect(await app.get(PaymentService).refundPending()).toBe(1);
      expect(await app.get(PaymentService).refundPending()).toBe(0);

      expect(providerCalls.map((call) => call.url)).toEqual([
        'https://api.razorpay.com/v1/payments/pay_1/refund',
        'https://api.razorpay.com/v1/payments/pay_1/refund',
      ]);
      expect(new Set(providerCalls.map((c) => c.headers['x-refund-idempotency']))).toEqual(
        new Set([payment.id]),
      );
      expect(await prisma.payment.findFirstOrThrow()).toMatchObject({
        status: 'REFUNDED',
        providerRefundId: expect.stringMatching(/^rfnd_/),
      });
    });

    it('settles a race between paying and cancelling without losing money or stock', async () => {
      for (let round = 0; round < 5; round += 1) {
        const { order, providerOrderId } = await orderWithPayment();
        const before = await stock();
        await Promise.all([
          webhook('payment.captured', { id: `pay_${round}`, order_id: providerOrderId }),
          app.inject({
            method: 'POST',
            url: `/api/v1/orders/${order.id}/cancel`,
            headers: shopper.session.headers,
            payload: {},
          }),
        ]);
        const status = await orderStatus(order.id);
        const payment = await prisma.payment.findUniqueOrThrow({ where: { orderId: order.id } });
        expect([status, payment.status, (await stock()) - before]).toEqual(
          status === 'PAID' ? ['PAID', 'CAPTURED', 0] : ['CANCELLED', 'REFUND_PENDING', 1],
        );
      }
    });
  });

  it('is off without credentials', async () => {
    const plain = await createTestApp({
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
    });
    try {
      const order = await placeOrder(app, shopper, variantId);
      const response = await plain.inject({
        method: 'POST',
        url: `/api/v1/orders/${order.id}/payment`,
        headers: shopper.session.headers,
      });
      expect(response.statusCode).toBe(503);
    } finally {
      await plain.close();
    }
  });
});
