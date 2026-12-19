import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { OrderService } from '../src/modules/orders/order.service.js';
import { registerAdmin, registerUser, type TestSession } from './helpers/auth.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase, resetRedis } from './helpers/database.js';

const address = {
  recipientName: 'Priya K',
  phone: '+91 98765 43210',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  postalCode: '560001',
};

describe('Checkout and orders API (integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let shoe: { id: string; variants: { id: string }[] };
  let sock: { id: string; variants: { id: string }[] };

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await resetRedis(app);
    const category = await createCategory(prisma, { name: 'Shoes' });
    shoe = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Trail Runner',
      variants: [
        {
          sku: 'TR-9',
          name: 'Black / 9',
          attributes: { size: '9' },
          priceMinor: 499_900,
          stock: 5,
        },
      ],
    });
    sock = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Wool Socks',
      variants: [{ sku: 'WS-1', priceMinor: 49_900, stock: 50 }],
    });
  });

  const stockOf = async (variantId: string) =>
    (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).availableQuantity;

  /** Registers a customer with a saved address and the given cart. */
  const shopper = async (lines: [string, number][]) => {
    await resetRedis(app); // registration is rate-limited per IP; tests register many users
    const session = await registerUser(app);
    const saved = await app.inject({
      method: 'POST',
      url: '/api/v1/me/addresses',
      headers: session.headers,
      payload: address,
    });
    for (const [variantId, quantity] of lines) {
      const added = await app.inject({
        method: 'POST',
        url: '/api/v1/cart/items',
        headers: session.headers,
        payload: { variantId, quantity },
      });
      expect(added.statusCode).toBe(200);
    }
    return { session, addressId: saved.json().id as string };
  };

  const checkout = (
    session: TestSession,
    body: Record<string, unknown>,
    key: string | null = randomUUID(),
  ) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/checkout',
      headers: { ...session.headers, ...(key ? { 'idempotency-key': key } : {}) },
      payload: body,
    });

  describe('the shopping journey', () => {
    it('register → cart → checkout → order history', async () => {
      const { session, addressId } = await shopper([
        [shoe.variants[0]!.id, 2],
        [sock.variants[0]!.id, 3],
      ]);
      const cart = await app.inject({
        method: 'GET',
        url: '/api/v1/cart',
        headers: session.headers,
      });
      const expectedTotal = cart.json().subtotal.amount;

      const placed = await checkout(session, { addressId, expectedTotalMinor: expectedTotal });
      expect(placed.statusCode).toBe(201);
      const order = placed.json();
      expect(order).toMatchObject({
        status: 'PENDING_PAYMENT',
        itemCount: 5,
        subtotal: { amount: 2 * 499_900 + 3 * 49_900, currency: 'INR' },
        shipping: { amount: 0, currency: 'INR' },
        total: { amount: expectedTotal, currency: 'INR' },
        shippingAddress: { recipientName: 'Priya K', city: 'Bengaluru', country: 'IN' },
        events: [{ fromStatus: null, toStatus: 'PENDING_PAYMENT' }],
      });
      expect(order.orderNumber).toMatch(/^CZ-\d{8}-[0-9A-Z]{6}$/);
      expect(order.items[0]).toMatchObject({
        sku: 'TR-9',
        productName: 'Trail Runner',
        variantName: 'Black / 9',
        attributes: { size: '9' },
        unitPrice: { amount: 499_900, currency: 'INR' },
        quantity: 2,
        lineTotal: { amount: 999_800, currency: 'INR' },
      });
      expect(Date.parse(order.expiresAt)).toBeGreaterThan(Date.now());

      // Stock is taken and recorded against the order.
      expect(await stockOf(shoe.variants[0]!.id)).toBe(3);
      const movements = await prisma.inventoryAdjustment.findMany({ where: { orderId: order.id } });
      expect(movements.map((m) => [m.reason, m.delta]).sort()).toEqual([
        ['ORDER_PLACED', -2],
        ['ORDER_PLACED', -3],
      ]);

      // The cart is used up; the next cart starts empty.
      const after = await app.inject({
        method: 'GET',
        url: '/api/v1/cart',
        headers: session.headers,
      });
      expect(after.json().items).toEqual([]);

      const history = await app.inject({
        method: 'GET',
        url: '/api/v1/orders',
        headers: session.headers,
      });
      expect(history.json()).toMatchObject({
        total: 1,
        items: [{ id: order.id, status: 'PENDING_PAYMENT', itemCount: 5 }],
      });
      const detail = await app.inject({
        method: 'GET',
        url: `/api/v1/orders/${order.id}`,
        headers: session.headers,
      });
      expect(detail.json()).toEqual(order);
    });

    it('keeps the order unchanged when the catalogue or address book changes later', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      const order = (await checkout(session, { addressId })).json();
      await prisma.productVariant.update({
        where: { id: sock.variants[0]!.id },
        data: { priceMinor: 1, name: 'Renamed' },
      });
      await prisma.address.update({ where: { id: addressId }, data: { city: 'Pune' } });
      const detail = (
        await app.inject({
          method: 'GET',
          url: `/api/v1/orders/${order.id}`,
          headers: session.headers,
        })
      ).json();
      expect(detail.items[0].unitPrice.amount).toBe(49_900);
      expect(detail.shippingAddress.city).toBe('Bengaluru');
    });
  });

  describe('validation', () => {
    it('requires a well-formed Idempotency-Key header', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      const missing = await checkout(session, { addressId }, null);
      expect(missing.statusCode).toBe(400);
      expect(missing.json().error.details).toEqual([
        { path: 'Idempotency-Key', message: 'header is required' },
      ]);
      expect((await checkout(session, { addressId }, 'bad key!')).statusCode).toBe(400);
    });

    it('rejects an empty cart and someone else’s address', async () => {
      const { session } = await shopper([]);
      const other = await shopper([]);
      const empty = await checkout(session, { addressId: other.addressId });
      expect(empty.statusCode).toBe(409);
      expect(empty.json().error.message).toBe('Your cart is empty');

      await app.inject({
        method: 'POST',
        url: '/api/v1/cart/items',
        headers: session.headers,
        payload: { variantId: sock.variants[0]!.id, quantity: 1 },
      });
      expect((await checkout(session, { addressId: other.addressId })).statusCode).toBe(404);
    });

    it('refuses to charge a different total than the customer saw', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 2]]);
      await prisma.productVariant.update({
        where: { id: sock.variants[0]!.id },
        data: { priceMinor: 59_900 },
      });
      const response = await checkout(session, { addressId, expectedTotalMinor: 99_800 });
      expect(response.statusCode).toBe(409);
      expect(response.json().error.details).toEqual([
        { path: 'expectedTotalMinor', message: 'the total is now 119800' },
      ]);
      expect(await prisma.order.count()).toBe(0);
    });

    it('rejects items that went off sale', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      await prisma.product.update({ where: { id: sock.id }, data: { status: 'ARCHIVED' } });
      const response = await checkout(session, { addressId });
      expect(response.statusCode).toBe(409);
      expect(response.json().error.details[0].message).toBe('WS-1 is no longer available');
    });
  });

  describe('stock correctness', () => {
    it('never oversells under concurrent checkouts', async () => {
      // 5 in stock, 12 customers each buying one, all at once.
      const shoppers = [];
      for (let i = 0; i < 12; i += 1) shoppers.push(await shopper([[shoe.variants[0]!.id, 1]]));
      await resetRedis(app);

      const responses = await Promise.all(
        shoppers.map(({ session, addressId }) => checkout(session, { addressId })),
      );
      const statuses = responses.map((response) => response.statusCode);
      expect(statuses.filter((status) => status === 201)).toHaveLength(5);
      expect(statuses.filter((status) => status === 409)).toHaveLength(7);
      expect(await stockOf(shoe.variants[0]!.id)).toBe(0);
      expect(await prisma.order.count()).toBe(5);
      expect(await prisma.inventoryAdjustment.count({ where: { reason: 'ORDER_PLACED' } })).toBe(5);
    });

    it('rolls everything back when one line can’t be filled', async () => {
      const { session, addressId } = await shopper([
        [sock.variants[0]!.id, 2],
        [shoe.variants[0]!.id, 3],
      ]);
      // Someone else takes the shoes between adding to cart and checking out.
      await prisma.inventory.update({
        where: { variantId: shoe.variants[0]!.id },
        data: { availableQuantity: 2 },
      });

      const response = await checkout(session, { addressId });
      expect(response.statusCode).toBe(409);
      expect(response.json().error.details[0].message).toBe('only 2 of TR-9 left');

      expect(await prisma.order.count()).toBe(0);
      expect(await prisma.inventoryAdjustment.count()).toBe(0);
      expect(await stockOf(sock.variants[0]!.id)).toBe(50);
      const cart = await app.inject({
        method: 'GET',
        url: '/api/v1/cart',
        headers: session.headers,
      });
      expect(cart.json().items).toHaveLength(2);
      expect(await prisma.idempotencyKey.count()).toBe(0);
    });
  });

  describe('idempotency', () => {
    it('replays the original order for a retry with the same key', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 2]]);
      const key = randomUUID();
      const first = await checkout(session, { addressId }, key);
      const retry = await checkout(session, { addressId }, key);

      expect(first.statusCode).toBe(201);
      expect(retry.statusCode).toBe(201);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(retry.json()).toEqual(first.json());
      expect(await prisma.order.count()).toBe(1);
      expect(await stockOf(sock.variants[0]!.id)).toBe(48);
    });

    it('places exactly one order for concurrent retries', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      const key = randomUUID();
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => checkout(session, { addressId }, key)),
      );
      expect(responses.map((response) => response.statusCode)).toEqual([201, 201, 201, 201, 201]);
      expect(new Set(responses.map((response) => response.json().id)).size).toBe(1);
      expect(
        responses.filter((response) => response.headers['idempotent-replayed'] === 'true'),
      ).toHaveLength(4);
      expect(await prisma.order.count()).toBe(1);
      expect(await stockOf(sock.variants[0]!.id)).toBe(49);
    });

    it('rejects reusing a key for a different request', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      const key = randomUUID();
      await checkout(session, { addressId }, key);
      const reused = await checkout(session, { addressId, expectedTotalMinor: 1 }, key);
      expect(reused.statusCode).toBe(409);
      expect(reused.json().error.message).toMatch(/already used for a different request/);
    });

    it('keeps keys per customer', async () => {
      const alice = await shopper([[sock.variants[0]!.id, 1]]);
      const bob = await shopper([[sock.variants[0]!.id, 1]]);
      const key = randomUUID();
      const a = await checkout(alice.session, { addressId: alice.addressId }, key);
      const b = await checkout(bob.session, { addressId: bob.addressId }, key);
      expect(a.json().id).not.toBe(b.json().id);
      expect(b.headers['idempotent-replayed']).toBeUndefined();
    });
  });

  describe('order lifecycle', () => {
    it('lets the customer cancel an unpaid order and restocks it', async () => {
      const { session, addressId } = await shopper([[shoe.variants[0]!.id, 2]]);
      const order = (await checkout(session, { addressId })).json();
      expect(await stockOf(shoe.variants[0]!.id)).toBe(3);

      const cancelled = await app.inject({
        method: 'POST',
        url: `/api/v1/orders/${order.id}/cancel`,
        headers: session.headers,
        payload: { reason: 'Changed my mind' },
      });
      expect(cancelled.statusCode).toBe(200);
      expect(cancelled.json()).toMatchObject({ status: 'CANCELLED', expiresAt: null });
      expect(cancelled.json().events.at(-1)).toMatchObject({
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'CANCELLED',
        reason: 'Changed my mind',
      });
      expect(await stockOf(shoe.variants[0]!.id)).toBe(5);

      const again = await app.inject({
        method: 'POST',
        url: `/api/v1/orders/${order.id}/cancel`,
        headers: session.headers,
        payload: {},
      });
      expect(again.statusCode).toBe(409);
      expect(await stockOf(shoe.variants[0]!.id)).toBe(5);
    });

    it('expires unpaid orders after the payment window and restocks them', async () => {
      const { session, addressId } = await shopper([[shoe.variants[0]!.id, 2]]);
      const fresh = (await checkout(session, { addressId })).json();
      const second = await shopper([[shoe.variants[0]!.id, 1]]);
      const stale = (await checkout(second.session, { addressId: second.addressId })).json();
      await prisma.order.update({
        where: { id: stale.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      expect(await app.get(OrderService).expireStale()).toBe(1);
      expect(await app.get(OrderService).expireStale()).toBe(0);

      const orders = await prisma.order.findMany({ select: { id: true, status: true } });
      expect(orders.find((o) => o.id === stale.id)?.status).toBe('EXPIRED');
      expect(orders.find((o) => o.id === fresh.id)?.status).toBe('PENDING_PAYMENT');
      expect(await stockOf(shoe.variants[0]!.id)).toBe(3);
      const event = await prisma.orderEvent.findFirstOrThrow({ where: { toStatus: 'EXPIRED' } });
      expect(event.actorId).toBeNull();
    });

    it('never shows or changes another customer’s order', async () => {
      const alice = await shopper([[sock.variants[0]!.id, 1]]);
      const bob = await shopper([]);
      const order = (await checkout(alice.session, { addressId: alice.addressId })).json();

      const view = await app.inject({
        method: 'GET',
        url: `/api/v1/orders/${order.id}`,
        headers: bob.session.headers,
      });
      const cancel = await app.inject({
        method: 'POST',
        url: `/api/v1/orders/${order.id}/cancel`,
        headers: bob.session.headers,
        payload: {},
      });
      expect(view.statusCode).toBe(404);
      expect(cancel.statusCode).toBe(404);
      const list = await app.inject({
        method: 'GET',
        url: '/api/v1/orders',
        headers: bob.session.headers,
      });
      expect(list.json().total).toBe(0);
    });
  });

  describe('admin', () => {
    it('lists, searches and updates orders, with audit', async () => {
      const { session, addressId } = await shopper([[sock.variants[0]!.id, 1]]);
      const order = (await checkout(session, { addressId })).json();
      await resetRedis(app);
      const admin = await registerAdmin(app, prisma);
      const call = (method: 'GET' | 'POST', url: string, payload?: Record<string, unknown>) =>
        app.inject({
          method,
          url: `/api/v1${url}`,
          headers: admin.headers,
          ...(payload ? { payload } : {}),
        });

      const list = await call(
        'GET',
        `/admin/orders?q=${order.orderNumber.slice(-6).toLowerCase()}`,
      );
      expect(list.json().items).toEqual([
        expect.objectContaining({
          id: order.id,
          customer: expect.objectContaining({ email: session.email }),
        }),
      ]);
      expect((await call('GET', `/admin/orders?q=${session.email}`)).json().total).toBe(1);

      const fulfilUnpaid = await call('POST', `/admin/orders/${order.id}/status`, {
        status: 'FULFILLED',
      });
      expect(fulfilUnpaid.statusCode).toBe(409);

      await prisma.order.update({
        where: { id: order.id },
        data: { status: 'PAID', paidAt: new Date() },
      });
      const fulfilled = await call('POST', `/admin/orders/${order.id}/status`, {
        status: 'FULFILLED',
        reason: 'Shipped via BlueDart',
      });
      expect(fulfilled.statusCode).toBe(200);
      expect(fulfilled.json().events.at(-1)).toMatchObject({
        toStatus: 'FULFILLED',
        actor: { id: admin.userId },
      });
      expect(fulfilled.json().fulfilledAt).not.toBeNull();

      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'order.status_change' },
      });
      expect(audit).toMatchObject({ entityId: order.id, actorId: admin.userId });
    });

    it('lets an admin cancel an unpaid order, restocking it', async () => {
      const { session, addressId } = await shopper([[shoe.variants[0]!.id, 1]]);
      const order = (await checkout(session, { addressId })).json();
      await resetRedis(app);
      const admin = await registerAdmin(app, prisma);
      const response = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/orders/${order.id}/status`,
        headers: admin.headers,
        payload: { status: 'CANCELLED' },
      });
      expect(response.json().status).toBe('CANCELLED');
      expect(await stockOf(shoe.variants[0]!.id)).toBe(5);
    });

    it('does not let an admin mark orders paid by hand', async () => {
      await resetRedis(app);
      const admin = await registerAdmin(app, prisma);
      const response = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/orders/${randomUUID()}/status`,
        headers: admin.headers,
        payload: { status: 'PAID' },
      });
      expect(response.statusCode).toBe(400);
    });
  });
});
