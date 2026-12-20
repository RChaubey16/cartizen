import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { loadConfig } from '../../config/app-config.js';
import { RazorpayProvider } from './razorpay.provider.js';

const SECRET = 'webhook-secret-0123456789';

function createProvider(overrides: Record<string, string> = {}) {
  return new RazorpayProvider(
    loadConfig({
      DATABASE_URL: 'postgresql://u:p@localhost/db',
      REDIS_URL: 'redis://localhost',
      AUTH_SECRET: 'x'.repeat(32),
      RAZORPAY_KEY_ID: 'rzp_test_key',
      RAZORPAY_KEY_SECRET: 'key-secret',
      RAZORPAY_WEBHOOK_SECRET: SECRET,
      ...overrides,
    }),
  );
}

const captured = {
  event: 'payment.captured',
  payload: {
    payment: {
      entity: {
        id: 'pay_1',
        order_id: 'order_1',
        amount: 5000,
        currency: 'INR',
        amount_refunded: 0,
        email: 'priya@example.com',
      },
    },
  },
};
const sign = (body: string, secret = SECRET) =>
  createHmac('sha256', secret).update(body).digest('hex');

describe('RazorpayProvider.verifyWebhook', () => {
  const body = JSON.stringify(captured);

  it('reads a correctly signed event, without personal data', () => {
    const webhook = createProvider().verifyWebhook(Buffer.from(body), {
      'x-razorpay-signature': sign(body),
      'x-razorpay-event-id': 'evt_1',
    });
    expect(webhook).toEqual({
      eventId: 'evt_1',
      type: 'payment.captured',
      action: {
        kind: 'captured',
        providerReference: 'order_1',
        providerPaymentId: 'pay_1',
        amountMinor: 5000,
        currency: 'INR',
      },
    });
  });

  it.each([
    ['a missing signature', undefined],
    ['an empty signature', ''],
    ['a signature that is not hex', 'zz'.repeat(32)],
    ['another secret', sign(body, 'another-secret-0123456789')],
    ['a signature of other bytes', sign(`${body} `)],
  ])('rejects %s', (_name, signature) => {
    expect(() =>
      createProvider().verifyWebhook(Buffer.from(body), { 'x-razorpay-signature': signature }),
    ).toThrow('Invalid webhook signature');
  });

  it('rejects everything when payments are not configured', () => {
    const provider = createProvider({
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
    });
    expect(provider.enabled).toBe(false);
    // An attacker could compute this: the secret would be the empty string.
    expect(() =>
      provider.verifyWebhook(Buffer.from(body), { 'x-razorpay-signature': sign(body, '') }),
    ).toThrow('Invalid webhook signature');
  });

  it.each(['payment.failed', 'payment.authorized', 'order.paid'])('ignores %s', (event) => {
    const other = JSON.stringify({ ...captured, event });
    const webhook = createProvider().verifyWebhook(Buffer.from(other), {
      'x-razorpay-signature': sign(other),
    });
    expect(webhook.action).toEqual({ kind: 'ignored' });
    expect(webhook.eventId).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('RazorpayProvider API calls', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates an order with basic auth and a fresh receipt each time', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('{"id":"order_9"}'));
    const provider = createProvider();
    const request = { amountMinor: 5000, currency: 'INR', orderNumber: 'CZ-1' };
    await expect(provider.createOrder(request)).resolves.toBe('order_9');
    await provider.createOrder(request);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    expect((init!.headers as Record<string, string>).authorization).toBe(
      `Basic ${Buffer.from('rzp_test_key:key-secret').toString('base64')}`,
    );
    const bodies = fetchMock.mock.calls.map(([, call]) => JSON.parse(String(call!.body)));
    expect(bodies[0]).toMatchObject({ amount: 5000, currency: 'INR' });
    expect(bodies[0].receipt).not.toBe(bodies[1].receipt);
  });

  it('hides provider errors behind SERVICE_UNAVAILABLE', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('{"error":"bad key"}', { status: 401 }));
    const failure = createProvider().refund('pay_1', 'idempotency-key');
    await expect(failure).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    await expect(failure).rejects.not.toThrow(/bad key/);
  });
});
