import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  GetProductCategoriesOutput,
  GetProductDetailsOutput,
  GetProductReviewsOutput,
  SearchProductsOutput,
} from '@cartizen/contracts';
import type { PrismaClient } from '@cartizen/database';
import { CatalogService } from '../src/modules/catalog/catalog.service.js';
import { flattenCategories } from '../src/modules/mcp/mcp.mapper.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp, TEST_ALLOWED_ORIGIN } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase, resetRedis } from './helpers/database.js';

const TOOL_NAMES = [
  'search_products',
  'get_product_details',
  'get_product_categories',
  'get_product_reviews',
  'check_product_inventory',
];

const HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
};

const PROTOCOLS = [
  { version: '2026-07-28', mode: { pin: '2026-07-28' } },
  { version: '2025-11-25', mode: 'legacy' as const },
];

describe.each(PROTOCOLS)('MCP server on protocol $version (integration)', ({ version, mode }) => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let url: URL;
  let client: Client;
  let bag: Awaited<ReturnType<typeof createProduct>>;
  let draft: Awaited<ReturnType<typeof createProduct>>;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    await app.listen(0, '127.0.0.1');
    url = new URL('/mcp', await app.getUrl());
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await resetRedis(app);
    const bags = await createCategory(prisma, { name: 'Bags' });
    const backpacks = await createCategory(prisma, { name: 'Backpacks', parentId: bags.id });
    bag = await createProduct(prisma, {
      categoryId: backpacks.id,
      name: 'Everyday Backpack',
      description: 'A sturdy daily bag.',
      variants: [
        { sku: 'BP-BLK', priceMinor: 249_900, stock: 40, attributes: { color: 'Black' } },
        { sku: 'BP-RED', priceMinor: 269_900, stock: 2, attributes: { color: 'Red' } },
      ],
      reviews: [{ rating: 5 }, { rating: 4 }, { rating: 1, status: 'PENDING' }],
    });
    await createProduct(prisma, {
      categoryId: bags.id,
      name: 'Canvas Tote',
      variants: [{ sku: 'TOTE', priceMinor: 79_900, stock: 0 }],
    });
    draft = await createProduct(prisma, {
      categoryId: bags.id,
      name: 'Secret Backpack',
      status: 'DRAFT',
    });
    client = new Client({ name: 'test-agent', version: '1.0.0' }, { versionNegotiation: { mode } });
    await client.connect(new StreamableHTTPClientTransport(url));
  });

  const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError ?? false).toBe(false);
    return result.structuredContent as T;
  };
  const callError = async (name: string, args: Record<string, unknown>): Promise<string> => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(true);
    return (result.content as { text: string }[])[0]!.text;
  };
  const rest = async (path: string) =>
    (await app.inject({ method: 'GET', url: `/api/v1${path}` })).json();
  const post = (
    payload: unknown,
    headers: Record<string, string> = {},
    remoteAddress = '127.0.0.1',
  ) =>
    app.inject({
      remoteAddress,
      method: 'POST',
      url: '/mcp',
      headers: { ...HEADERS, ...headers },
      payload: JSON.stringify(payload),
    });

  describe('discovery', () => {
    it('identifies itself and lists the five read-only tools', async () => {
      expect(client.getNegotiatedProtocolVersion()).toBe(version);
      expect(client.getServerVersion()).toMatchObject({ name: 'cartizen', version: '1.1.0' });
      expect(client.getServerCapabilities()?.tools).toBeDefined();
      expect(client.getInstructions()).toMatch(/untrusted/);

      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(TOOL_NAMES);
      for (const tool of tools) {
        expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
        expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
        expect(tool.outputSchema).toMatchObject({ type: 'object' });
      }
    });

    it('marks tools that return user-written text as untrusted', async () => {
      const { tools } = await client.listTools();
      for (const name of ['get_product_details', 'get_product_reviews']) {
        expect(tools.find((tool) => tool.name === name)?.description).toMatch(/untrusted/);
      }
    });

    it('also serves older 2025 clients', async () => {
      const response = await post({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'old-agent', version: '1.0.0' },
        },
      });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain('"protocolVersion":"2025-06-18"');

      const called = await post(
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'search_products', arguments: { query: 'backpack' } },
        },
        { 'mcp-protocol-version': '2025-06-18' },
      );
      expect(called.statusCode).toBe(200);
      expect(called.body).toContain('Everyday Backpack');
    });
  });

  describe('REST parity', () => {
    it('search_products matches GET /products', async () => {
      const cases: [Record<string, unknown>, string][] = [
        [{}, ''],
        [{ query: 'bakpack' }, 'q=bakpack'],
        [{ category: 'bags', sort: 'price_asc' }, 'category=bags&sort=price_asc'],
        [{ category: 'backpacks' }, 'category=backpacks'],
        [{ inStockOnly: true, maxPrice: 300_000 }, 'inStockOnly=true&maxPrice=300000'],
        [{ page: 2, pageSize: 1 }, 'page=2&pageSize=1'],
      ];
      for (const [args, query] of cases) {
        const mcp = await call<SearchProductsOutput>('search_products', args);
        const api = await rest(`/products?${query}`);
        expect(mcp.total).toBe(api.total);
        expect(mcp.items.map((item) => item.id)).toEqual(
          api.items.map((item: { id: string }) => item.id),
        );
        for (const [index, item] of mcp.items.entries()) {
          const { isFeatured: _f, image: _i, hoverImage: _h, ...shared } = api.items[index];
          expect(shared).toMatchObject({ slug: item.slug, inStock: item.inStock });
          // Everything MCP returns is in the REST answer, apart from the display strings.
          expect(item).toMatchObject(shared);
        }
      }
    });

    it('get_product_details matches GET /products/:id, by id and slug', async () => {
      const api = await rest(`/products/${bag.id}`);
      for (const product of [bag.id, bag.slug]) {
        const mcp = await call<GetProductDetailsOutput>('get_product_details', { product });
        expect(mcp).toMatchObject({
          id: api.id,
          description: api.description,
          descriptionTruncated: false,
          options: api.options,
          variants: api.variants,
          categoryPath: api.breadcrumbs,
          variantCount: 2,
        });
        expect(mcp.variants[0]!.price.display).toBe('₹2,499.00');
      }
    });

    it('get_product_categories matches GET /categories', async () => {
      const mcp = await call<GetProductCategoriesOutput>('get_product_categories');
      expect(mcp.items).toEqual(flattenCategories((await rest('/categories')).items));
      expect(mcp.items.map((item) => item.path)).toEqual(['Bags', 'Bags > Backpacks']);
    });

    it('get_product_reviews matches GET /products/:id/reviews, approved only', async () => {
      const mcp = await call<GetProductReviewsOutput>('get_product_reviews', {
        product: bag.slug,
        sort: 'highest',
      });
      const api = await rest(`/products/${bag.slug}/reviews?sort=highest`);
      expect(mcp).toMatchObject({ summary: api.summary, total: 2, items: api.items });
    });

    it('check_product_inventory matches GET /variants/:id/inventory', async () => {
      for (const variant of bag.variants) {
        const mcp = await call('check_product_inventory', { variantId: variant.id });
        expect(mcp).toEqual(await rest(`/variants/${variant.id}/inventory`));
      }
    });
  });

  describe('safety', () => {
    it('never reveals unlisted products or exact stock', async () => {
      const search = await call<SearchProductsOutput>('search_products', { query: 'secret' });
      expect(search.items.map((item) => item.id)).not.toContain(draft.id);

      for (const [tool, args] of [
        ['get_product_details', { product: draft.id }],
        ['get_product_reviews', { product: draft.id }],
        ['check_product_inventory', { variantId: draft.variants[0]!.id }],
      ] as const) {
        expect(JSON.parse(await callError(tool, args)).error.code).toBe('NOT_FOUND');
      }

      const details = await call<GetProductDetailsOutput>('get_product_details', {
        product: bag.id,
      });
      expect(details.variants.map((variant) => variant.quantityRemaining)).toEqual([null, 2]);
    });

    it('returns only the documented fields', async () => {
      const details = await call<GetProductDetailsOutput>('get_product_details', {
        product: bag.id,
      });
      expect(Object.keys(details).sort()).toEqual(
        [
          'category',
          'categoryPath',
          'description',
          'descriptionTruncated',
          'id',
          'imageUrls',
          'inStock',
          'name',
          'options',
          'priceRange',
          'rating',
          'slug',
          'variantCount',
          'variants',
        ].sort(),
      );
    });

    it('cuts very long descriptions and reviews', async () => {
      await prisma.product.update({
        where: { id: bag.id },
        data: { description: 'x'.repeat(9000) },
      });
      await prisma.review.updateMany({ data: { body: 'y'.repeat(3000) } });
      const details = await call<GetProductDetailsOutput>('get_product_details', {
        product: bag.id,
      });
      expect(details.descriptionTruncated).toBe(true);
      expect(details.description).toHaveLength(4000);
      const reviews = await call<GetProductReviewsOutput>('get_product_reviews', {
        product: bag.id,
      });
      expect(reviews.items[0]).toMatchObject({ bodyTruncated: true });
      expect(reviews.items[0]!.body).toHaveLength(1000);
    });

    it('explains invalid arguments', async () => {
      expect(await callError('search_products', { maxprice: 5 })).toMatch(/maxprice/);
      expect(await callError('search_products', { pageSize: 500 })).toMatch(/pageSize/);
      expect(await callError('check_product_inventory', { variantId: 'BP-BLK' })).toMatch(
        /variantId/,
      );
    });

    it('hides internal errors', async () => {
      const spy = jest
        .spyOn(app.get(CatalogService), 'getProduct')
        .mockRejectedValue(new Error('connect ECONNREFUSED db.internal:5432'));
      try {
        const text = await callError('get_product_details', { product: bag.id });
        expect(JSON.parse(text).error).toMatchObject({
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
          requestId: expect.any(String),
        });
        expect(text).not.toContain('db.internal');
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('transport', () => {
    const listTools = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };

    it('keeps the request id and security headers', async () => {
      const response = await post(listTools, { 'x-request-id': 'agent-42' });
      expect(response.statusCode).toBe(200);
      expect(response.headers['x-request-id']).toBe('agent-42');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
    });

    it('correlates error results with the request id', async () => {
      const response = await post(
        {
          ...listTools,
          method: 'tools/call',
          params: { name: 'get_product_details', arguments: { product: 'nope' } },
        },
        { 'x-request-id': 'agent-43' },
      );
      expect(response.body).toContain('agent-43');
    });

    it.each(['GET', 'DELETE'] as const)('answers %s with 405', async (method) => {
      const response = await app.inject({
        method,
        url: '/mcp',
        headers: { accept: HEADERS.accept },
      });
      expect(response.statusCode).toBe(405);
    });

    it('rejects batches', async () => {
      expect((await post([listTools, listTools])).statusCode).toBe(400);
    });

    it('rejects foreign and same-host browser origins, allows configured ones', async () => {
      expect((await post(listTools, { origin: 'https://evil.example' })).statusCode).toBe(403);
      const rebound = await post(listTools, {
        origin: 'http://evil.example',
        host: 'evil.example',
      });
      expect(rebound.statusCode).toBe(403);
      expect((await post(listTools, { origin: TEST_ALLOWED_ORIGIN })).statusCode).toBe(200);
    });

    it('is not under the REST prefix', async () => {
      const response = await app.inject({ method: 'POST', url: '/api/v1/mcp', payload: {} });
      expect(response.statusCode).toBe(404);
    });

    it('rate-limits per IP', async () => {
      // Its own address, so the connected client's background requests don't count.
      const ip = '203.0.113.7';
      const statuses: number[] = [];
      for (let i = 0; i < 121; i += 1) statuses.push((await post(listTools, {}, ip)).statusCode);
      expect(statuses.slice(0, 120).every((status) => status === 200)).toBe(true);
      expect(statuses[120]).toBe(429);
      expect((await post(listTools, {}, '203.0.113.8')).statusCode).toBe(200);
    });
  });
});
