import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { registerAdmin, registerUser, type TestSession } from './helpers/auth.js';
import { createCategory } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase, resetRedis } from './helpers/database.js';

type AdminProduct = {
  id: string;
  slug: string;
  status: string;
  variants: {
    id: string;
    sku: string;
    stock: number;
    isActive: boolean;
    price: { amount: number };
  }[];
  images: { id: string; variantId: string | null }[];
};

const ANY_UUID = '01936b2e-0000-7000-8000-000000000001';

describe('Admin API (integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let admin: TestSession;
  let categoryId: string;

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
    admin = await registerAdmin(app, prisma);
    categoryId = (await createCategory(prisma, { name: 'Shoes' })).id;
  });

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: unknown,
    session: TestSession = admin,
  ) =>
    app.inject({
      method,
      url: `/api/v1${url}`,
      headers: session.headers,
      ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
    });

  const newProduct = (overrides: Record<string, unknown> = {}) => ({
    categoryId,
    name: 'Trail Runner',
    description: 'Grippy trail shoe',
    variants: [
      {
        sku: 'TR-BLK-9',
        name: 'Black / 9',
        attributes: { color: 'Black', size: '9' },
        priceMinor: 499_900,
        initialStock: 10,
      },
      {
        sku: 'TR-BLK-10',
        name: 'Black / 10',
        attributes: { color: 'Black', size: '10' },
        priceMinor: 499_900,
        initialStock: 0,
      },
    ],
    images: [
      { url: 'https://img.example/tr.jpg', altText: 'Trail Runner' },
      { url: 'https://img.example/tr-9.jpg', variantSku: 'TR-BLK-9' },
    ],
    ...overrides,
  });

  const createProduct = async (overrides: Record<string, unknown> = {}) => {
    const response = await call('POST', '/admin/products', newProduct(overrides));
    expect(response.statusCode).toBe(201);
    return response.json<AdminProduct>();
  };

  describe('access control', () => {
    it('rejects anonymous and customer callers on every admin endpoint', async () => {
      const spec = (await app.inject({ method: 'GET', url: '/api/docs/openapi.json' })).json<{
        paths: Record<string, Record<string, unknown>>;
      }>();
      const routes = Object.entries(spec.paths)
        .filter(([path]) => path.startsWith('/api/v1/admin'))
        .flatMap(([path, methods]) =>
          Object.keys(methods).map((method) => ({
            method: method.toUpperCase() as 'GET' | 'POST' | 'PATCH' | 'DELETE',
            url: path.replace(/\{[^}]+\}/g, ANY_UUID),
          })),
        );
      expect(routes.length).toBeGreaterThanOrEqual(17);

      const customer = await registerUser(app);
      for (const route of routes) {
        const anonymous = await app.inject({ method: route.method, url: route.url, payload: {} });
        const asCustomer = await app.inject({
          method: route.method,
          url: route.url,
          headers: customer.headers,
          payload: {},
        });
        expect([route, anonymous.statusCode]).toEqual([route, 401]);
        expect([route, asCustomer.statusCode]).toEqual([route, 403]);
      }
      expect(await prisma.auditLog.count()).toBe(0);
    });

    it('applies a demotion on the next request', async () => {
      await prisma.user.update({ where: { id: admin.userId }, data: { role: 'CUSTOMER' } });
      // The admin CLI revokes sessions on role changes; this test edits the DB directly, so drop cached sessions.
      await resetRedis(app);
      expect((await call('GET', '/admin/products')).statusCode).toBe(403);
    });
  });

  describe('products', () => {
    it('creates a draft product with variants, stock and images, end to end', async () => {
      const product = await createProduct();
      expect(product).toMatchObject({ slug: 'trail-runner', status: 'DRAFT' });
      expect(product.variants.map((v) => [v.sku, v.stock])).toEqual([
        ['TR-BLK-9', 10],
        ['TR-BLK-10', 0],
      ]);
      expect(product.images[1]?.variantId).toBe(product.variants[0]?.id);

      // Drafts are invisible to shoppers.
      expect((await call('GET', `/products/${product.slug}`)).statusCode).toBe(404);

      const published = await call('POST', `/admin/products/${product.id}/status`, {
        status: 'ACTIVE',
      });
      expect(published.json().status).toBe('ACTIVE');

      const storefront = await app.inject({
        method: 'GET',
        url: `/api/v1/products/${product.slug}`,
      });
      expect(storefront.statusCode).toBe(200);
      expect(storefront.json().variants).toEqual([
        expect.objectContaining({ sku: 'TR-BLK-9', availability: 'IN_STOCK' }),
        expect.objectContaining({ sku: 'TR-BLK-10', availability: 'OUT_OF_STOCK' }),
      ]);

      // Starting stock is recorded as history, and the creation is audited.
      const history = await call(
        'GET',
        `/admin/variants/${product.variants[0]?.id}/inventory-adjustments`,
      );
      expect(history.json().items).toEqual([
        expect.objectContaining({ delta: 10, quantityAfter: 10, reason: 'RESTOCK' }),
      ]);
      const audit = await call('GET', `/admin/audit-logs?entityId=${product.id}`);
      expect(audit.json().items.map((entry: { action: string }) => entry.action)).toEqual([
        'product.status_change',
        'product.create',
      ]);
      expect(audit.json().items[0]).toMatchObject({
        entityLabel: 'Trail Runner',
        actor: { id: admin.userId },
        agent: null,
      });

      const variantId = product.variants[0]!.id;
      expect((await call('GET', `/admin/variants/${variantId}`)).json()).toMatchObject({
        sku: 'TR-BLK-9',
        stock: 10,
        product: { id: product.id, name: 'Trail Runner', status: 'ACTIVE' },
      });
      expect((await call('GET', `/admin/variants/${ANY_UUID}`)).statusCode).toBe(404);
      await call('POST', `/admin/variants/${variantId}/inventory-adjustments`, {
        delta: 1,
        reason: 'RESTOCK',
      });
      const stockLog = await call('GET', `/admin/audit-logs?entityId=${variantId}`);
      expect(stockLog.json().items[0].entityLabel).toBe('Trail Runner · Black / 9 (TR-BLK-9)');
      expect((await call('GET', '/admin/products')).json().items[0].imageUrl).toBe(
        'https://img.example/tr.jpg',
      );
    });

    it('generates unique slugs and rejects taken ones', async () => {
      const first = await createProduct();
      const second = await createProduct({
        variants: [{ sku: 'OTHER-1', name: 'One', priceMinor: 100 }],
        images: [],
      });
      expect(first.slug).toBe('trail-runner');
      expect(second.slug).toMatch(/^trail-runner-[0-9a-f]{6}$/);

      const taken = await call('POST', '/admin/products', newProduct({ slug: 'trail-runner' }));
      expect(taken.statusCode).toBe(409);
    });

    it('rejects SKUs that are already in use', async () => {
      await createProduct();
      const response = await call('POST', '/admin/products', newProduct({ name: 'Other' }));
      expect(response.statusCode).toBe(409);
      expect(response.json().error.details).toEqual(
        expect.arrayContaining([{ path: 'sku', message: 'TR-BLK-9 is taken' }]),
      );
      expect(await prisma.product.count()).toBe(1);
    });

    it('rolls back everything when part of a create fails', async () => {
      const response = await call('POST', '/admin/products', newProduct({ categoryId: ANY_UUID }));
      expect(response.statusCode).toBe(404);
      expect(await prisma.product.count()).toBe(0);
      expect(await prisma.productVariant.count()).toBe(0);
      expect(await prisma.auditLog.count()).toBe(0);
    });

    it('enforces status transitions', async () => {
      const product = await createProduct({
        variants: [{ sku: 'ONLY-1', name: 'Only', priceMinor: 100, isActive: false }],
        images: [],
      });
      const publish = await call('POST', `/admin/products/${product.id}/status`, {
        status: 'ACTIVE',
      });
      expect(publish.statusCode).toBe(409);
      expect(publish.json().error.message).toMatch(/at least one variant/);

      await call('POST', `/admin/products/${product.id}/status`, { status: 'ARCHIVED' });
      const revive = await call('POST', `/admin/products/${product.id}/status`, {
        status: 'ACTIVE',
      });
      expect(revive.statusCode).toBe(409);
      expect(revive.json().error.message).toBe('Cannot change status from ARCHIVED to ACTIVE');

      const again = await call('POST', `/admin/products/${product.id}/status`, {
        status: 'ARCHIVED',
      });
      expect(again.statusCode).toBe(200);
      expect(await prisma.auditLog.count({ where: { action: 'product.status_change' } })).toBe(1);
    });

    it('refreshes cached storefront data after an edit', async () => {
      const product = await createProduct();
      await call('POST', `/admin/products/${product.id}/status`, { status: 'ACTIVE' });
      const before = await app.inject({ method: 'GET', url: `/api/v1/products/${product.id}` });
      expect(before.json().name).toBe('Trail Runner'); // now cached

      await call('PATCH', `/admin/products/${product.id}`, { name: 'Trail Runner 2' });
      await call('PATCH', `/admin/variants/${product.variants[0]?.id}`, { priceMinor: 449_900 });

      const after = await app.inject({ method: 'GET', url: `/api/v1/products/${product.id}` });
      expect(after.json().name).toBe('Trail Runner 2');
      expect(after.json().variants[0].price.amount).toBe(449_900);

      const tree = await app.inject({ method: 'GET', url: '/api/v1/categories' });
      expect(tree.json().items[0].productCount).toBe(1);
      await call('POST', `/admin/products/${product.id}/status`, { status: 'ARCHIVED' });
      const treeAfter = await app.inject({ method: 'GET', url: '/api/v1/categories' });
      expect(treeAfter.json().items[0].productCount).toBe(0);
      expect(
        (await app.inject({ method: 'GET', url: `/api/v1/products/${product.id}` })).statusCode,
      ).toBe(404);
    });

    it('lists products in every status with search', async () => {
      const product = await createProduct();
      await createProduct({
        name: 'Road Racer',
        variants: [{ sku: 'RR-1', name: 'One', priceMinor: 1 }],
        images: [],
      });
      await call('POST', `/admin/products/${product.id}/status`, { status: 'ARCHIVED' });

      const all = await call('GET', '/admin/products');
      expect(all.json().total).toBe(2);
      const archived = await call('GET', '/admin/products?status=ARCHIVED');
      expect(archived.json().items).toEqual([
        expect.objectContaining({
          id: product.id,
          variantCount: 2,
          activeVariantCount: 2,
          totalStock: 10,
        }),
      ]);
      const bySku = await call('GET', '/admin/products?q=rr-1');
      expect(bySku.json().items.map((item: { name: string }) => item.name)).toEqual(['Road Racer']);
    });
  });

  describe('variants and images', () => {
    it('adds a variant in the product currency only', async () => {
      const product = await createProduct();
      const added = await call('POST', `/admin/products/${product.id}/variants`, {
        sku: 'tr-blk-11',
        name: 'Black / 11',
        priceMinor: 519_900,
        initialStock: 4,
      });
      expect(added.statusCode).toBe(201);
      expect(added.json()).toMatchObject({ sku: 'TR-BLK-11', stock: 4 });

      const usd = await call('POST', `/admin/products/${product.id}/variants`, {
        sku: 'TR-USD',
        name: 'USD',
        priceMinor: 100,
        currency: 'USD',
      });
      expect(usd.statusCode).toBe(409);
    });

    it('rejects images pointing at another product’s variant', async () => {
      const first = await createProduct();
      const second = await createProduct({
        name: 'Other',
        variants: [{ sku: 'O-1', name: 'One', priceMinor: 1 }],
        images: [],
      });
      const response = await call('POST', `/admin/products/${second.id}/images`, {
        url: 'https://img.example/x.jpg',
        variantId: first.variants[0]?.id,
      });
      expect(response.statusCode).toBe(400);
    });

    it('updates and deletes images', async () => {
      const product = await createProduct();
      const imageId = product.images[0]?.id;
      const updated = await call('PATCH', `/admin/images/${imageId}`, { altText: 'Side view' });
      expect(updated.json().altText).toBe('Side view');
      expect((await call('DELETE', `/admin/images/${imageId}`)).statusCode).toBe(204);
      expect((await call('DELETE', `/admin/images/${imageId}`)).statusCode).toBe(404);
    });
  });

  describe('inventory adjustments', () => {
    it('adds and removes stock with history', async () => {
      const product = await createProduct();
      const variantId = product.variants[0]?.id;
      const url = `/admin/variants/${variantId}/inventory-adjustments`;

      const removed = await call('POST', url, {
        delta: -3,
        reason: 'DAMAGE',
        note: 'Water damage',
      });
      expect(removed.statusCode).toBe(201);
      expect(removed.json()).toMatchObject({
        delta: -3,
        quantityAfter: 7,
        reason: 'DAMAGE',
        note: 'Water damage',
        actor: { id: admin.userId, name: 'Admin' },
      });

      const tooMany = await call('POST', url, { delta: -8, reason: 'CORRECTION' });
      expect(tooMany.statusCode).toBe(409);

      const stock = await prisma.inventory.findUniqueOrThrow({ where: { variantId } });
      expect(stock.availableQuantity).toBe(7);
      expect((await call('GET', url)).json().total).toBe(2);
    });

    it('never goes negative under concurrent decrements', async () => {
      const product = await createProduct();
      const variantId = product.variants[0]?.id; // 10 in stock
      const url = `/admin/variants/${variantId}/inventory-adjustments`;

      const responses = await Promise.all(
        Array.from({ length: 25 }, () => call('POST', url, { delta: -1, reason: 'CORRECTION' })),
      );
      const statuses = responses.map((response) => response.statusCode);
      expect(statuses.filter((status) => status === 201)).toHaveLength(10);
      expect(statuses.filter((status) => status === 409)).toHaveLength(15);

      const stock = await prisma.inventory.findUniqueOrThrow({ where: { variantId } });
      expect(stock.availableQuantity).toBe(0);
      const adjustments = await prisma.inventoryAdjustment.findMany({
        where: { variantId, reason: 'CORRECTION' },
      });
      expect(adjustments).toHaveLength(10);
      expect(new Set(adjustments.map((a) => a.quantityAfter))).toEqual(
        new Set([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]),
      );
    });

    it('returns 404 for unknown variants', async () => {
      const response = await call('POST', `/admin/variants/${ANY_UUID}/inventory-adjustments`, {
        delta: 5,
        reason: 'RESTOCK',
      });
      expect(response.statusCode).toBe(404);
    });
  });

  describe('categories', () => {
    it('creates, moves and deletes categories', async () => {
      const created = await call('POST', '/admin/categories', {
        name: 'Running Shoes',
        parentId: categoryId,
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toMatchObject({ slug: 'running-shoes', parentId: categoryId });

      const tree = await app.inject({ method: 'GET', url: '/api/v1/categories' });
      expect(tree.json().items[0].children[0].slug).toBe('running-shoes');

      const moved = await call('PATCH', `/admin/categories/${created.json().id}`, {
        parentId: null,
      });
      expect(moved.json().parentId).toBeNull();

      expect((await call('DELETE', `/admin/categories/${created.json().id}`)).statusCode).toBe(204);
      expect((await call('GET', '/admin/categories')).json().items).toHaveLength(1);
    });

    it('refuses to create a cycle', async () => {
      const child = (
        await call('POST', '/admin/categories', { name: 'Child', parentId: categoryId })
      ).json();
      const self = await call('PATCH', `/admin/categories/${categoryId}`, { parentId: categoryId });
      const cycle = await call('PATCH', `/admin/categories/${categoryId}`, { parentId: child.id });
      expect(self.statusCode).toBe(409);
      expect(cycle.statusCode).toBe(409);
    });

    it('refuses to delete a category that still has products or children', async () => {
      await createProduct();
      const response = await call('DELETE', `/admin/categories/${categoryId}`);
      expect(response.statusCode).toBe(409);
    });
  });
});
