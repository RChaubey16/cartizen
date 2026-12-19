import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { registerUser, TEST_PASSWORD, type TestSession } from './helpers/auth.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase, resetRedis } from './helpers/database.js';

const CART_COOKIE = 'cartizen_cart';

/**
 * Reads the anonymous cart cookie from a response.
 *
 * @param setCookie - The response's Set-Cookie header.
 * @returns The cookie pair to send back, if one was set.
 */
function cartCookieFrom(setCookie: string | string[] | undefined): string | undefined {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const match = headers.map((h) => new RegExp(`^${CART_COOKIE}=([^;]+)`).exec(h)).find(Boolean);
  return match ? `${CART_COOKIE}=${match[1]}` : undefined;
}

describe('Cart API (integration)', () => {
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
        { sku: 'TR-9', priceMinor: 499_900, stock: 8 },
        { sku: 'TR-10', priceMinor: 519_900, stock: 2 },
      ],
    });
    sock = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Wool Socks',
      variants: [{ sku: 'WS-1', priceMinor: 49_900, stock: 50 }],
    });
  });

  const asUser = (session: TestSession) => ({ headers: session.headers });
  const add = (variantId: string, quantity: number, headers: Record<string, string> = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      headers,
      payload: { variantId, quantity },
    });
  const getCart = (headers: Record<string, string> = {}) =>
    app.inject({ method: 'GET', url: '/api/v1/cart', headers });

  describe('signed-in carts', () => {
    it('starts empty without creating anything', async () => {
      const user = await registerUser(app);
      const response = await getCart(asUser(user).headers);
      expect(response.json()).toEqual({
        id: null,
        items: [],
        itemCount: 0,
        subtotal: null,
        checkoutReady: false,
      });
      expect(await prisma.cart.count()).toBe(0);
    });

    it('adds items with server-side prices and totals', async () => {
      const user = await registerUser(app);
      await add(shoe.variants[0]!.id, 2, user.headers);
      const response = await add(sock.variants[0]!.id, 3, user.headers);
      expect(response.statusCode).toBe(200);
      const cart = response.json();
      expect(cart.items.map((i: { sku: string; quantity: number }) => [i.sku, i.quantity])).toEqual(
        [
          ['TR-9', 2],
          ['WS-1', 3],
        ],
      );
      expect(cart.subtotal).toEqual({ amount: 2 * 499_900 + 3 * 49_900, currency: 'INR' });
      expect(cart.itemCount).toBe(5);
      expect(cart.checkoutReady).toBe(true);
    });

    it('adds to an existing line instead of duplicating it', async () => {
      const user = await registerUser(app);
      await add(shoe.variants[0]!.id, 1, user.headers);
      const cart = (await add(shoe.variants[0]!.id, 2, user.headers)).json();
      expect(cart.items).toHaveLength(1);
      expect(cart.items[0].quantity).toBe(3);
    });

    it('rejects quantities above the stock or the per-line limit', async () => {
      const user = await registerUser(app);
      const overStock = await add(shoe.variants[1]!.id, 3, user.headers);
      expect(overStock.statusCode).toBe(409);
      expect(overStock.json().error.message).toBe('Only 2 left in stock');

      await add(sock.variants[0]!.id, 10, user.headers);
      const overLimit = await add(sock.variants[0]!.id, 1, user.headers);
      expect(overLimit.statusCode).toBe(409);
    });

    it('rejects variants that are not for sale', async () => {
      const user = await registerUser(app);
      await prisma.productVariant.update({
        where: { id: sock.variants[0]!.id },
        data: { isActive: false },
      });
      expect((await add(sock.variants[0]!.id, 1, user.headers)).statusCode).toBe(404);
      await prisma.product.update({ where: { id: shoe.id }, data: { status: 'DRAFT' } });
      expect((await add(shoe.variants[0]!.id, 1, user.headers)).statusCode).toBe(404);
    });

    it('updates and removes lines, only in the caller’s own cart', async () => {
      const alice = await registerUser(app);
      const bob = await registerUser(app);
      const line = (await add(sock.variants[0]!.id, 1, alice.headers)).json().items[0];

      const updated = await app.inject({
        method: 'PATCH',
        url: `/api/v1/cart/items/${line.id}`,
        headers: alice.headers,
        payload: { quantity: 4 },
      });
      expect(updated.json().items[0].quantity).toBe(4);

      for (const method of ['PATCH', 'DELETE'] as const) {
        const response = await app.inject({
          method,
          url: `/api/v1/cart/items/${line.id}`,
          headers: bob.headers,
          ...(method === 'PATCH' ? { payload: { quantity: 1 } } : {}),
        });
        expect(response.statusCode).toBe(404);
      }

      const removed = await app.inject({
        method: 'DELETE',
        url: `/api/v1/cart/items/${line.id}`,
        headers: alice.headers,
      });
      expect(removed.json().items).toEqual([]);
    });

    it('flags lines that became unavailable and leaves them out of the total', async () => {
      const user = await registerUser(app);
      await add(shoe.variants[0]!.id, 4, user.headers);
      await add(sock.variants[0]!.id, 1, user.headers);
      await prisma.inventory.update({
        where: { variantId: shoe.variants[0]!.id },
        data: { availableQuantity: 1 },
      });
      const cart = (await getCart(user.headers)).json();
      expect(cart.items.map((i: { issue: string | null }) => i.issue)).toEqual([
        'INSUFFICIENT_STOCK',
        null,
      ]);
      expect(cart.subtotal.amount).toBe(49_900);
      expect(cart.checkoutReady).toBe(false);
    });

    it('reflects price changes immediately', async () => {
      const user = await registerUser(app);
      await add(sock.variants[0]!.id, 2, user.headers);
      await prisma.productVariant.update({
        where: { id: sock.variants[0]!.id },
        data: { priceMinor: 39_900 },
      });
      expect((await getCart(user.headers)).json().subtotal.amount).toBe(79_800);
    });

    it('requires the CSRF token for signed-in writes', async () => {
      const user = await registerUser(app);
      const response = await add(sock.variants[0]!.id, 1, { cookie: user.cookie });
      expect(response.statusCode).toBe(403);
    });

    it('rejects mixing currencies', async () => {
      const user = await registerUser(app);
      const category = await createCategory(prisma, { name: 'Imports' });
      const usd = await createProduct(prisma, {
        categoryId: category.id,
        name: 'Import',
        variants: [{ sku: 'USD-1', priceMinor: 1_000, currency: 'USD' }],
      });
      await add(sock.variants[0]!.id, 1, user.headers);
      expect((await add(usd.variants[0]!.id, 1, user.headers)).statusCode).toBe(409);
    });

    it('keeps one active cart per user under concurrent first adds', async () => {
      const user = await registerUser(app);
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => add(sock.variants[0]!.id, 1, user.headers)),
      );
      expect(responses.every((response) => response.statusCode === 200)).toBe(true);
      expect(await prisma.cart.count({ where: { userId: user.userId } })).toBe(1);
      expect((await getCart(user.headers)).json().items[0].quantity).toBe(5);
    });
  });

  describe('anonymous carts', () => {
    it('creates a cart behind an HttpOnly cookie and keeps using it', async () => {
      const first = await add(shoe.variants[0]!.id, 1);
      expect(first.statusCode).toBe(200);
      expect(String(first.headers['set-cookie'])).toMatch(
        /cartizen_cart=.*HttpOnly.*SameSite=Lax/i,
      );
      const cookie = cartCookieFrom(first.headers['set-cookie'])!;

      await add(sock.variants[0]!.id, 2, { cookie });
      const cart = (await getCart({ cookie })).json();
      expect(cart.items).toHaveLength(2);
      expect(await prisma.cart.count()).toBe(1);

      // A stranger without the cookie sees nothing.
      expect((await getCart()).json().items).toEqual([]);
      // Only a hash of the token is stored.
      const stored = await prisma.cart.findFirstOrThrow();
      expect(stored.anonymousTokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(cookie).not.toContain(stored.anonymousTokenHash!);
    });

    it('ignores forged or expired cart cookies', async () => {
      expect((await getCart({ cookie: `${CART_COOKIE}=${'A'.repeat(43)}` })).json().id).toBeNull();
      const cookie = cartCookieFrom((await add(sock.variants[0]!.id, 1)).headers['set-cookie'])!;
      await prisma.cart.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await getCart({ cookie })).json().id).toBeNull();
    });

    it('merges into the account cart at login and clears the cookie', async () => {
      const user = await registerUser(app);
      await add(sock.variants[0]!.id, 2, user.headers);

      const cookie = cartCookieFrom((await add(sock.variants[0]!.id, 3)).headers['set-cookie'])!;
      await add(shoe.variants[0]!.id, 1, { cookie });

      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { cookie },
        payload: { email: user.email, password: TEST_PASSWORD },
      });
      expect(login.statusCode).toBe(200);
      expect(String(login.headers['set-cookie'])).toMatch(new RegExp(`${CART_COOKIE}=;`));

      const cart = (await getCart(user.headers)).json();
      expect(cart.items.map((i: { sku: string; quantity: number }) => [i.sku, i.quantity])).toEqual(
        [
          ['WS-1', 5],
          ['TR-9', 1],
        ],
      );
      expect(await prisma.cart.findFirstOrThrow({ where: { userId: null } })).toMatchObject({
        status: 'MERGED',
      });
    });

    it('becomes the new account’s cart at registration', async () => {
      const cookie = cartCookieFrom((await add(sock.variants[0]!.id, 2)).headers['set-cookie'])!;
      const registered = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        headers: { cookie },
        payload: { email: 'new@example.com', password: TEST_PASSWORD, name: 'New' },
      });
      const session = String(registered.headers['set-cookie']).match(
        /cartizen_session=([^;]+)/,
      )![1];
      const cart = (await getCart({ cookie: `cartizen_session=${session}` })).json();
      expect(cart.items[0]).toMatchObject({ sku: 'WS-1', quantity: 2 });
    });
  });
});
