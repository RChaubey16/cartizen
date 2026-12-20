import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  CategoryTreeResponseSchema,
  ErrorResponseSchema,
  ProductDetailSchema,
  ProductListResponseSchema,
  ReviewListResponseSchema,
  VariantInventorySchema,
} from '@cartizen/contracts';
import type { PrismaClient } from '@cartizen/database';
import { RedisService } from '../src/infrastructure/redis/redis.service.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase } from './helpers/database.js';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

describe('Catalogue API (integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  const ids: Record<string, string> = {};

  const get = async (url: string) => app.inject({ method: 'GET', url: `/api/v1${url}` });
  const listNames = async (query: string) => {
    const res = await get(`/products${query}`);
    expect(res.statusCode).toBe(200);
    return ProductListResponseSchema.parse(res.json()).items.map((item) => item.name);
  };

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);

    const bags = await createCategory(prisma, { name: 'Bags', sortOrder: 0 });
    const apparel = await createCategory(prisma, { name: 'Apparel', sortOrder: 1 });
    const backpacks = await createCategory(prisma, { name: 'Backpacks', parentId: bags.id });
    const wallets = await createCategory(prisma, { name: 'Wallets', parentId: bags.id });
    const tees = await createCategory(prisma, { name: 'Tees', parentId: apparel.id });
    Object.assign(ids, { bags: bags.id, backpacks: backpacks.id });

    const everyday = await createProduct(prisma, {
      categoryId: backpacks.id,
      name: 'Everyday Backpack',
      description: 'Water resistant laptop bag for daily commutes.',
      isFeatured: true,
      createdAt: daysAgo(30),
      images: 2,
      variants: [
        {
          name: 'Black',
          sku: 'EB-BLK',
          priceMinor: 2499_00,
          attributes: { color: 'Black' },
          stock: 50,
        },
        {
          name: 'Grey',
          sku: 'EB-GRY',
          priceMinor: 2699_00,
          attributes: { color: 'Grey' },
          stock: 0,
        },
        {
          name: 'Red',
          sku: 'EB-RED',
          priceMinor: 999_00,
          attributes: { color: 'Red' },
          isActive: false,
        },
      ],
      reviews: [
        { rating: 5, createdAt: daysAgo(3) },
        { rating: 4, createdAt: daysAgo(2) },
        { rating: 1, status: 'PENDING' },
        { rating: 2, status: 'REJECTED' },
      ],
    });
    const rolltop = await createProduct(prisma, {
      categoryId: backpacks.id,
      name: 'Rolltop Backpack',
      createdAt: daysAgo(1),
      variants: [{ name: 'Green', sku: 'RT-GRN', priceMinor: 3999_00, stock: 3 }],
    });
    await createProduct(prisma, {
      categoryId: wallets.id,
      name: 'Slim Wallet',
      createdAt: daysAgo(10),
      variants: [{ sku: 'SW-TAN', priceMinor: 999_00, stock: 0 }],
    });
    await createProduct(prisma, {
      categoryId: tees.id,
      name: 'Crew Tee',
      description: 'Organic cotton, relaxed fit.',
      createdAt: daysAgo(20),
      variants: [
        { sku: 'CT-BLK-M', priceMinor: 599_00, attributes: { color: 'Black', size: 'M' } },
        { sku: 'CT-BLK-L', priceMinor: 599_00, attributes: { color: 'Black', size: 'L' } },
      ],
    });
    const draft = await createProduct(prisma, {
      categoryId: backpacks.id,
      name: 'Draft Duffel Backpack',
      status: 'DRAFT',
      variants: [{ sku: 'DD-1', priceMinor: 10_00 }],
    });
    await createProduct(prisma, { categoryId: bags.id, name: 'Archived Tote', status: 'ARCHIVED' });
    await createProduct(prisma, {
      categoryId: bags.id,
      name: 'Ghost Bag',
      variants: [{ sku: 'GB-1', isActive: false }],
    });

    Object.assign(ids, {
      everyday: everyday.id,
      everydayBlack: everyday.variants[0]?.id,
      everydayRed: everyday.variants[2]?.id,
      rolltopGreen: rolltop.variants[0]?.id,
      draftVariant: draft.variants[0]?.id,
    });

    app = await createTestApp();
    await app.get(RedisService).client.flushdb();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('GET /products', () => {
    it('lists only active products with an active variant, newest first', async () => {
      const res = await get('/products');
      expect(res.statusCode).toBe(200);
      const body = ProductListResponseSchema.parse(res.json());
      expect(body.items.map((item) => item.name)).toEqual([
        'Rolltop Backpack',
        'Slim Wallet',
        'Crew Tee',
        'Everyday Backpack',
      ]);
      expect(body).toMatchObject({ page: 1, pageSize: 20, total: 4 });
    });

    it('returns complete product cards', async () => {
      const body = ProductListResponseSchema.parse((await get('/products?q=everyday')).json());
      expect(body.items[0]).toMatchObject({
        name: 'Everyday Backpack',
        slug: 'everyday-backpack',
        isFeatured: true,
        inStock: true,
        category: { slug: 'backpacks', name: 'Backpacks' },
        // The inactive ₹999 variant is excluded from the price range.
        priceRange: {
          min: { amount: 2499_00, currency: 'INR' },
          max: { amount: 2699_00, currency: 'INR' },
        },
        rating: { average: 4.5, count: 2 },
        image: { url: 'https://images.example.com/everyday-backpack-1.jpg' },
        hoverImage: { url: 'https://images.example.com/everyday-backpack-2.jpg' },
      });
    });

    it('marks products with no stock as out of stock', async () => {
      const body = ProductListResponseSchema.parse((await get('/products?q=wallet')).json());
      expect(body.items[0]).toMatchObject({ name: 'Slim Wallet', inStock: false });
    });

    it('paginates with a stable total', async () => {
      const page2 = ProductListResponseSchema.parse(
        (await get('/products?pageSize=3&page=2')).json(),
      );
      expect(page2.items.map((item) => item.name)).toEqual(['Everyday Backpack']);
      expect(page2.total).toBe(4);

      const beyond = ProductListResponseSchema.parse(
        (await get('/products?pageSize=3&page=9')).json(),
      );
      expect(beyond.items).toEqual([]);
      expect(beyond.total).toBe(4);
    });

    it('filters by category slug or id, including subcategories', async () => {
      expect(await listNames('?category=bags')).toEqual([
        'Rolltop Backpack',
        'Slim Wallet',
        'Everyday Backpack',
      ]);
      expect(await listNames(`?category=${ids['backpacks']}`)).toEqual([
        'Rolltop Backpack',
        'Everyday Backpack',
      ]);
    });

    it('returns 404 for an unknown category', async () => {
      const res = await get('/products?category=does-not-exist');
      expect(res.statusCode).toBe(404);
      expect(ErrorResponseSchema.parse(res.json()).error.code).toBe('NOT_FOUND');
    });

    it('filters by price range in minor units', async () => {
      expect(await listNames('?minPrice=250000&sort=price_asc')).toEqual([
        'Everyday Backpack',
        'Rolltop Backpack',
      ]);
      expect(await listNames('?maxPrice=100000&sort=price_asc')).toEqual([
        'Crew Tee',
        'Slim Wallet',
      ]);
    });

    it('filters to in-stock products', async () => {
      expect(await listNames('?inStockOnly=true')).not.toContain('Slim Wallet');
      expect(await listNames('?inStockOnly=false')).toContain('Slim Wallet');
    });

    it('applies price and stock filters to the same variant', async () => {
      // Everyday's only variant above ₹2,600 (Grey) is out of stock, so it must not match.
      expect(await listNames('?minPrice=260000&inStockOnly=true')).toEqual(['Rolltop Backpack']);
    });

    it('filters featured products', async () => {
      expect(await listNames('?featured=true')).toEqual(['Everyday Backpack']);
    });

    it.each([
      ['price_asc', ['Crew Tee', 'Slim Wallet', 'Everyday Backpack', 'Rolltop Backpack']],
      ['price_desc', ['Rolltop Backpack', 'Everyday Backpack', 'Slim Wallet', 'Crew Tee']],
      ['name_asc', ['Crew Tee', 'Everyday Backpack', 'Rolltop Backpack', 'Slim Wallet']],
    ])('sorts by %s', async (sort, expected) => {
      expect(await listNames(`?sort=${sort}`)).toEqual(expected);
    });

    describe('search', () => {
      it('matches stemmed words in names', async () => {
        expect((await listNames('?q=backpacks')).sort()).toEqual([
          'Everyday Backpack',
          'Rolltop Backpack',
        ]);
      });

      it('tolerates typos', async () => {
        expect((await listNames('?q=backpak')).sort()).toEqual([
          'Everyday Backpack',
          'Rolltop Backpack',
        ]);
      });

      it('matches descriptions', async () => {
        expect(await listNames('?q=cotton')).toEqual(['Crew Tee']);
        expect(await listNames('?q=laptop')).toEqual(['Everyday Backpack']);
      });

      it('never returns draft products', async () => {
        expect(await listNames('?q=duffel')).toEqual([]);
      });

      it('ranks better matches first', async () => {
        expect((await listNames('?q=everyday backpack'))[0]).toBe('Everyday Backpack');
      });

      it('treats input as data, not SQL or wildcards', async () => {
        expect(await listNames(`?q=${encodeURIComponent("'; DROP TABLE products; --")}`)).toEqual(
          [],
        );
        expect(await listNames('?q=%25')).toEqual([]);
        expect(await listNames('')).toHaveLength(4);
      });
    });

    it.each([
      ['pageSize=500', 'pageSize'],
      ['page=0', 'page'],
      ['minPrice=500&maxPrice=100', 'minPrice'],
      ['sort=random', 'sort'],
      ['inStockOnly=maybe', 'inStockOnly'],
    ])('rejects invalid query %s', async (query, path) => {
      const res = await get(`/products?${query}`);
      expect(res.statusCode).toBe(400);
      const body = ErrorResponseSchema.parse(res.json());
      expect(body.error.code).toBe('VALIDATION_FAILED');
      expect(body.error.details?.map((detail) => detail.path)).toContain(path);
    });
  });

  describe('GET /categories/:category/products', () => {
    it('lists products in the category tree', async () => {
      const res = await get('/categories/bags/products?sort=name_asc');
      expect(res.statusCode).toBe(200);
      expect(ProductListResponseSchema.parse(res.json()).items.map((item) => item.name)).toEqual([
        'Everyday Backpack',
        'Rolltop Backpack',
        'Slim Wallet',
      ]);
    });

    it('returns 404 for an unknown category', async () => {
      expect((await get('/categories/nope/products')).statusCode).toBe(404);
    });
  });

  describe('GET /products/:product', () => {
    it('returns the same product by slug and by id', async () => {
      const bySlug = await get('/products/everyday-backpack');
      const byId = await get(`/products/${ids['everyday']}`);
      expect(bySlug.statusCode).toBe(200);
      expect(byId.json()).toEqual(bySlug.json());
    });

    it('returns full detail with live availability', async () => {
      const product = ProductDetailSchema.parse((await get('/products/everyday-backpack')).json());
      expect(product.breadcrumbs.map((crumb) => crumb.slug)).toEqual(['bags', 'backpacks']);
      expect(product.images).toHaveLength(2);
      expect(product.options).toEqual([{ name: 'color', values: ['Black', 'Grey'] }]);
      expect(product.variants.map((variant) => [variant.sku, variant.availability])).toEqual([
        ['EB-BLK', 'IN_STOCK'],
        ['EB-GRY', 'OUT_OF_STOCK'],
      ]);
      expect(product.inStock).toBe(true);
      expect(product.rating).toEqual({ average: 4.5, count: 2 });
    });

    it('shows exact quantities only when stock is low', async () => {
      const product = ProductDetailSchema.parse((await get('/products/rolltop-backpack')).json());
      expect(product.variants[0]).toMatchObject({
        availability: 'LOW_STOCK',
        quantityRemaining: 3,
      });
    });

    it.each(['draft-duffel-backpack', 'archived-tote', 'ghost-bag', 'no-such-product'])(
      'returns 404 for %s',
      async (slug) => {
        const res = await get(`/products/${slug}`);
        expect(res.statusCode).toBe(404);
        expect(ErrorResponseSchema.parse(res.json()).error.code).toBe('NOT_FOUND');
      },
    );

    it('rejects malformed references', async () => {
      expect((await get('/products/Not%20A%20Slug!')).statusCode).toBe(400);
    });

    it('caches product content but always reads stock live', async () => {
      await get('/products/everyday-backpack');
      const cached = await app
        .get(RedisService)
        .client.get(`catalog:v1:product:${ids['everyday']}`);
      expect(cached).not.toBeNull();

      await prisma.inventory.update({
        where: { variantId: ids['everydayBlack'] },
        data: { availableQuantity: 0 },
      });
      const product = ProductDetailSchema.parse((await get('/products/everyday-backpack')).json());
      expect(product.variants[0]?.availability).toBe('OUT_OF_STOCK');
      expect(product.inStock).toBe(false);

      await prisma.inventory.update({
        where: { variantId: ids['everydayBlack'] },
        data: { availableQuantity: 50 },
      });
    });

    it('hides a product as soon as it is archived, even when cached', async () => {
      await get('/products/rolltop-backpack');
      await prisma.product.update({
        where: { slug: 'rolltop-backpack' },
        data: { status: 'ARCHIVED' },
      });
      expect((await get('/products/rolltop-backpack')).statusCode).toBe(404);
      await prisma.product.update({
        where: { slug: 'rolltop-backpack' },
        data: { status: 'ACTIVE' },
      });
    });
  });

  describe('GET /products/:product/reviews', () => {
    it('lists approved reviews only, with a summary', async () => {
      const res = await get('/products/everyday-backpack/reviews');
      expect(res.statusCode).toBe(200);
      const body = ReviewListResponseSchema.parse(res.json());
      expect(body.items.map((review) => review.rating)).toEqual([4, 5]); // newest first
      expect(body.total).toBe(2);
      expect(body.summary).toEqual({
        average: 4.5,
        count: 2,
        distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 1 },
      });
    });

    it('sorts and paginates', async () => {
      const body = ReviewListResponseSchema.parse(
        (await get('/products/everyday-backpack/reviews?sort=highest&pageSize=1')).json(),
      );
      expect(body.items.map((review) => review.rating)).toEqual([5]);
      expect(body.total).toBe(2);
    });

    it('returns an empty list and null average when there are no reviews', async () => {
      const body = ReviewListResponseSchema.parse((await get('/products/crew-tee/reviews')).json());
      expect(body.items).toEqual([]);
      expect(body.summary).toMatchObject({ average: null, count: 0 });
    });

    it('returns 404 for products that are not public', async () => {
      expect((await get('/products/draft-duffel-backpack/reviews')).statusCode).toBe(404);
    });
  });

  describe('GET /categories', () => {
    it('returns the ordered tree with rolled-up counts of listable products', async () => {
      const res = await get('/categories');
      expect(res.statusCode).toBe(200);
      const { items } = CategoryTreeResponseSchema.parse(res.json());
      expect(items.map((node) => [node.slug, node.productCount])).toEqual([
        ['bags', 3],
        ['apparel', 1],
      ]);
      expect(items[0]?.children.map((node) => [node.slug, node.productCount])).toEqual([
        ['backpacks', 2],
        ['wallets', 1],
      ]);
    });
  });

  describe('GET /variants/:variantId/inventory', () => {
    it('returns availability for an active variant', async () => {
      const res = await get(`/variants/${ids['rolltopGreen']}/inventory`);
      expect(res.statusCode).toBe(200);
      expect(VariantInventorySchema.parse(res.json())).toEqual({
        variantId: ids['rolltopGreen'],
        sku: 'RT-GRN',
        availability: 'LOW_STOCK',
        quantityRemaining: 3,
      });
    });

    it('returns 404 for inactive variants and variants of hidden products', async () => {
      expect((await get(`/variants/${ids['everydayRed']}/inventory`)).statusCode).toBe(404);
      expect((await get(`/variants/${ids['draftVariant']}/inventory`)).statusCode).toBe(404);
      expect(
        (await get('/variants/019b3a4e-7c1d-7f00-8000-0123456789ab/inventory')).statusCode,
      ).toBe(404);
    });

    it('rejects ids that are not UUIDs', async () => {
      const res = await get('/variants/not-a-uuid/inventory');
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_FAILED');
    });
  });

  describe('OpenAPI', () => {
    it('documents every catalogue endpoint and its query parameters', async () => {
      const spec = (await app.inject({ method: 'GET', url: '/api/docs/openapi.json' })).json();
      expect(Object.keys(spec.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/products',
          '/api/v1/products/{product}',
          '/api/v1/products/{product}/reviews',
          '/api/v1/categories',
          '/api/v1/categories/{category}/products',
          '/api/v1/variants/{variantId}/inventory',
        ]),
      );
      const params = spec.paths['/api/v1/products'].get.parameters.map(
        (param: { name: string }) => param.name,
      );
      expect(params).toEqual(
        expect.arrayContaining([
          'q',
          'category',
          'minPrice',
          'maxPrice',
          'inStockOnly',
          'sort',
          'page',
        ]),
      );
    });
  });
});
