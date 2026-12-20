import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  AgentCheckout,
  AuditLogListResponse,
  BeginCheckoutOutput,
  Cart,
  CreatedAccessToken,
  GetOrderStatusOutput,
  McpCart,
} from '@cartizen/contracts';
import type { PrismaClient } from '@cartizen/database';
import { registerAdmin } from './helpers/auth.js';
import { createCategory, createProduct } from './helpers/catalog-factory.js';
import { createTestApp } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase } from './helpers/database.js';
import { createShopper, placeOrder, type Shopper } from './helpers/shop.js';

const ALL_SCOPES = ['cart:write', 'orders:read', 'checkout:initiate'];
const CART_TOOLS = [
  'get_cart',
  'create_cart',
  'add_item_to_cart',
  'update_cart_item',
  'remove_cart_item',
];

const PROTOCOLS = [
  { version: '2026-07-28', mode: { pin: '2026-07-28' } },
  { version: '2025-11-25', mode: 'legacy' as const },
];

describe.each(PROTOCOLS)('Agent access on protocol $version (integration)', ({ mode }) => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let url: URL;
  let shopper: Shopper;
  let shoe: string;
  let sock: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp({ WEB_APP_URL: 'https://shop.example' });
    await app.listen(0, '127.0.0.1');
    url = new URL('/mcp', await app.getUrl());
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const category = await createCategory(prisma, { name: 'Shoes' });
    const runner = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Trail Runner',
      variants: [{ sku: 'TR-9', priceMinor: 499_900, stock: 5 }],
    });
    const socks = await createProduct(prisma, {
      categoryId: category.id,
      name: 'Wool Socks',
      variants: [{ sku: 'SOCK', priceMinor: 49_900, stock: 20 }],
    });
    shoe = runner.variants[0]!.id;
    sock = socks.variants[0]!.id;
    shopper = await createShopper(app);
  });

  const api = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    payload?: object,
    headers = shopper.session.headers,
  ) => app.inject({ method, url: `/api/v1${path}`, headers, ...(payload ? { payload } : {}) });

  const createToken = async (
    scopes = ALL_SCOPES,
    headers = shopper.session.headers,
  ): Promise<CreatedAccessToken> => {
    const response = await api('POST', '/me/access-tokens', { name: 'My agent', scopes }, headers);
    expect(response.statusCode).toBe(201);
    return response.json();
  };

  const connect = async (token?: string): Promise<Client> => {
    const client = new Client(
      { name: 'test-agent', version: '1.0.0' },
      { versionNegotiation: { mode } },
    );
    await client.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: token ? { headers: { authorization: `Bearer ${token}` } } : {},
      }),
    );
    return client;
  };

  const call = async <T>(client: Client, name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError ?? false).toBe(false);
    return result.structuredContent as T;
  };
  const callError = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(true);
    return (result.content as { text: string }[])[0]!.text;
  };

  /** Connects an agent, fills the cart and prepares a checkout. */
  const prepareCheckout = async () => {
    const agent = await connect((await createToken()).token);
    await call(agent, 'add_item_to_cart', { variantId: shoe, quantity: 2 });
    const checkout = await call<BeginCheckoutOutput>(agent, 'begin_checkout');
    return { agent, checkout, path: `/me/agent-checkouts/${checkout.checkoutId}` };
  };
  const confirm = (path: string, addressId = shopper.addressId, headers?: Record<string, string>) =>
    api('POST', `${path}/confirm`, { addressId }, headers);

  describe('access tokens', () => {
    it('shows the secret once and stores only its hash', async () => {
      const created = await createToken(['cart:write']);
      expect(created.token).toMatch(/^ctz_[\w-]{43}$/);
      expect(created).toMatchObject({ status: 'ACTIVE', scopes: ['cart:write'], lastUsedAt: null });
      expect(created.token.startsWith(created.prefix)).toBe(true);

      const list = await api('GET', '/me/access-tokens');
      expect(list.json().items).toHaveLength(1);
      expect(list.body).not.toContain(created.token);
      const row = await prisma.accessToken.findFirstOrThrow();
      expect(JSON.stringify(row)).not.toContain(created.token);
      expect(await prisma.auditLog.count({ where: { action: 'access_token.create' } })).toBe(1);
    });

    it('needs a session, a CSRF token and at least one known scope', async () => {
      const body = { name: 'x', scopes: ['cart:write'] };
      const { cookie } = shopper.session;
      expect((await api('POST', '/me/access-tokens', body, {})).statusCode).toBe(401);
      expect((await api('POST', '/me/access-tokens', body, { cookie })).statusCode).toBe(403);
      for (const scopes of [[], ['orders:place']]) {
        expect((await api('POST', '/me/access-tokens', { ...body, scopes })).statusCode).toBe(400);
      }
    });

    it('limits active tokens, also for parallel requests', async () => {
      await prisma.accessToken.createMany({
        data: Array.from({ length: 19 }, (_, index) => ({
          userId: shopper.session.userId,
          name: `Agent ${index}`,
          tokenHash: randomUUID(),
          tokenPrefix: 'ctz_abcdef',
          scopes: ['cart:write'],
          expiresAt: new Date(Date.now() + 86_400_000),
        })),
      });
      const body = { name: 'x', scopes: ['cart:write'] };
      const responses = await Promise.all(
        [1, 2, 3].map(() => api('POST', '/me/access-tokens', body)),
      );
      expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    });

    it('is never accepted by the REST API', async () => {
      const { token } = await createToken();
      const headers = { authorization: `Bearer ${token}` };
      for (const path of ['/me', '/me/access-tokens', '/me/agent-checkouts', '/orders']) {
        expect((await api('GET', path, undefined, headers)).statusCode).toBe(401);
      }
    });

    it('stops working as soon as it is revoked', async () => {
      const created = await createToken();
      const agent = await connect(created.token);
      await call(agent, 'get_cart');
      expect((await prisma.accessToken.findFirstOrThrow()).lastUsedAt).not.toBeNull();

      const other = await createShopper(app);
      const path = `/me/access-tokens/${created.id}`;
      expect((await api('DELETE', path, undefined, other.session.headers)).statusCode).toBe(404);
      await call(agent, 'get_cart');

      expect((await api('DELETE', path)).statusCode).toBe(204);
      expect((await api('DELETE', path)).statusCode).toBe(204);
      await expect(agent.callTool({ name: 'get_cart', arguments: {} })).rejects.toThrow();
      expect((await api('GET', '/me/access-tokens')).json().items[0].status).toBe('REVOKED');
      expect(await prisma.auditLog.count({ where: { action: 'access_token.revoke' } })).toBe(1);
    });

    it('answers 401 for unknown, malformed and expired tokens', async () => {
      const { token } = await createToken();
      await prisma.accessToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      for (const authorization of [
        `Bearer ${token}`,
        `Bearer ctz_${'a'.repeat(43)}`,
        'Bearer nonsense',
        'Bearer ',
        'Basic dXNlcjpwYXNz',
      ]) {
        const response = await app.inject({
          method: 'POST',
          url: '/mcp',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            authorization,
          },
          payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        });
        expect(response.statusCode).toBe(401);
        expect(response.headers['www-authenticate']).toMatch(/^Bearer/);
        expect(response.json().error.code).toBe('UNAUTHORIZED');
      }
    });
  });

  describe('tools by scope', () => {
    it('lists only what the token allows, and never a way to place an order', async () => {
      const agentTools = async (token?: string) =>
        (await (await connect(token)).listTools()).tools.map((tool) => tool.name).slice(5);
      expect(await agentTools()).toEqual([]);
      expect(await agentTools((await createToken(['cart:write'])).token)).toEqual(CART_TOOLS);
      expect(await agentTools((await createToken(['orders:read'])).token)).toEqual([
        'get_order_status',
      ]);
      const all = await agentTools((await createToken()).token);
      expect(all).toEqual([...CART_TOOLS, 'begin_checkout', 'get_order_status']);
      expect(all.join()).not.toMatch(/place|confirm|pay/);
    });

    it('marks tools that change something', async () => {
      const { tools } = await (await connect((await createToken()).token)).listTools();
      const writes = tools.filter((tool) => !tool.annotations?.readOnlyHint).map((t) => t.name);
      expect(writes).toEqual([
        'create_cart',
        'add_item_to_cart',
        'update_cart_item',
        'remove_cart_item',
        'begin_checkout',
      ]);
    });

    it('refuses tools outside the scope', async () => {
      const reader = await connect((await createToken(['orders:read'])).token);
      const attempt = reader
        .callTool({ name: 'add_item_to_cart', arguments: { variantId: shoe } })
        .then((result) => result.isError === true)
        .catch(() => true);
      expect(await attempt).toBe(true);
      expect(await prisma.cartItem.count()).toBe(0);
    });
  });

  describe('cart', () => {
    it('works on the same cart as the storefront, and audits the agent', async () => {
      const { id: agentTokenId, token } = await createToken();
      const agent = await connect(token);
      const created = await call<McpCart>(agent, 'create_cart');
      expect(await call<McpCart>(agent, 'create_cart')).toEqual(created);

      await call(agent, 'add_item_to_cart', { variantId: shoe, quantity: 2 });
      const cart = await call<McpCart>(agent, 'add_item_to_cart', { variantId: sock });
      expect(cart.id).toBe(created.id);

      const rest = (await api('GET', '/cart')).json<Cart>();
      expect(cart).toMatchObject({
        id: rest.id,
        itemCount: rest.itemCount,
        checkoutReady: rest.checkoutReady,
        subtotal: rest.subtotal,
        items: rest.items.map((item) => ({
          itemId: item.id,
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          issue: item.issue,
        })),
      });

      const shoes = cart.items.find((item) => item.variantId === shoe)!.itemId;
      const socks = cart.items.find((item) => item.variantId === sock)!.itemId;
      await call(agent, 'update_cart_item', { itemId: shoes, quantity: 1 });
      const left = await call<McpCart>(agent, 'remove_cart_item', { itemId: socks });
      expect(left.items).toMatchObject([{ itemId: shoes, quantity: 1 }]);

      const audit = await prisma.auditLog.findMany({
        where: { entityType: 'cart' },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.map((entry) => entry.action)).toEqual([
        'cart.create',
        'cart.add_item',
        'cart.add_item',
        'cart.update_item',
        'cart.remove_item',
      ]);
      for (const entry of audit) {
        expect(entry.actorId).toBe(shopper.session.userId);
        expect(entry).toMatchObject({ agentTokenId, agentName: 'My agent' });
      }
      expect(audit.at(-1)!.entityLabel).toMatch(/^Wool Socks · .+ \(SOCK\)$/);
    });

    it('keeps to the stock and to the user’s own cart', async () => {
      const agent = await connect((await createToken()).token);
      expect(await callError(agent, 'add_item_to_cart', { variantId: shoe, quantity: 6 })).toMatch(
        /CONFLICT/,
      );
      const cart = await call<McpCart>(agent, 'add_item_to_cart', { variantId: shoe });

      const other = await createShopper(app);
      const intruder = await connect((await createToken(ALL_SCOPES, other.session.headers)).token);
      const { itemId } = cart.items[0]!;
      expect((await call<McpCart>(intruder, 'get_cart')).items).toEqual([]);
      expect(await callError(intruder, 'remove_cart_item', { itemId })).toMatch(/NOT_FOUND/);
      expect(await callError(intruder, 'update_cart_item', { itemId, quantity: 3 })).toMatch(
        /NOT_FOUND/,
      );
    });
  });

  describe('checkout', () => {
    it('prepares without ordering; the user confirms and gets the order', async () => {
      const { agent, checkout, path } = await prepareCheckout();
      expect(checkout).toMatchObject({
        status: 'PENDING',
        itemCount: 2,
        total: { amount: 999_800, currency: 'INR' },
        confirmUrl: `https://shop.example/checkout/confirm/${checkout.checkoutId}`,
      });
      expect(await prisma.order.count()).toBe(0);
      const stock = () => prisma.inventory.findUniqueOrThrow({ where: { variantId: shoe } });
      expect((await stock()).availableQuantity).toBe(5);

      const review = (await api('GET', path)).json<AgentCheckout>();
      expect(review).toMatchObject({
        status: 'PENDING',
        agent: { name: 'My agent' },
        items: [{ sku: 'TR-9', quantity: 2 }],
        orderId: null,
      });

      const ref = { checkoutId: checkout.checkoutId };
      expect(await call(agent, 'get_order_status', ref)).toEqual({
        checkoutStatus: 'PENDING',
        order: null,
      });

      const confirmed = await confirm(path);
      expect(confirmed.statusCode).toBe(200);
      const order = confirmed.json();
      expect(order).toMatchObject({ status: 'PENDING_PAYMENT', total: { amount: 999_800 } });
      expect((await stock()).availableQuantity).toBe(3);

      const status = await call<GetOrderStatusOutput>(agent, 'get_order_status', ref);
      expect(status).toMatchObject({
        checkoutStatus: 'CONFIRMED',
        order: { orderNumber: order.orderNumber, status: 'PENDING_PAYMENT' },
      });
      expect(JSON.stringify(status)).not.toMatch(/Priya|MG Road|98765|560001/);
      expect(
        await prisma.auditLog.findFirstOrThrow({ where: { action: 'agent_checkout.confirm' } }),
      ).toMatchObject({
        actorId: shopper.session.userId,
        entityId: checkout.checkoutId,
        agentTokenId: null, // the user confirmed, not the agent
      });

      const origin = async (orderId: string) =>
        (await api('GET', `/me/agent-checkouts?orderId=${orderId}`)).json().items;
      expect(await origin(order.id)).toMatchObject([
        { id: checkout.checkoutId, agent: { name: 'My agent' } },
      ]);
      const direct = await placeOrder(app, shopper, sock);
      expect(await origin(direct.id)).toEqual([]);

      const admin = await registerAdmin(app, prisma);
      const log = async (byAgent: boolean) =>
        (
          await api('GET', `/admin/audit-logs?byAgent=${byAgent}`, undefined, admin.headers)
        ).json<AuditLogListResponse>().items;
      const byAgent = await log(true);
      expect(byAgent.map((entry) => entry.action)).toEqual([
        'agent_checkout.begin',
        'cart.add_item',
      ]);
      expect(byAgent[0]!.agent?.name).toBe('My agent');
      expect((await log(false)).every((entry) => entry.agent === null)).toBe(true);
    });

    it('places one order when confirmed twice, also at the same time', async () => {
      const { path } = await prepareCheckout();
      const responses = await Promise.all([confirm(path), confirm(path), confirm(path)]);
      responses.push(await confirm(path));
      expect(responses.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
      expect(new Set(responses.map((r) => r.json().id)).size).toBe(1);
      expect(await prisma.order.count()).toBe(1);
    });

    it.each([
      ['the cart', () => api('POST', '/cart/items', { variantId: sock, quantity: 1 })],
      [
        'a price',
        () =>
          prisma.productVariant.update({ where: { id: shoe }, data: { priceMinor: 1_000_000 } }),
      ],
      [
        'the items but not the total',
        async () => {
          await prisma.productVariant.update({
            where: { id: sock },
            data: { priceMinor: 999_800 },
          });
          const cart = (await api('GET', '/cart')).json<Cart>();
          await api('DELETE', `/cart/items/${cart.items[0]!.id}`);
          await api('POST', '/cart/items', { variantId: sock, quantity: 1 });
        },
      ],
      [
        'the stock',
        () =>
          prisma.inventory.update({ where: { variantId: shoe }, data: { availableQuantity: 1 } }),
      ],
    ])('refuses to confirm after %s changed', async (_name, change) => {
      const { path } = await prepareCheckout();
      await change();
      expect((await confirm(path)).statusCode).toBe(409);
      expect(await prisma.order.count()).toBe(0);
      expect((await api('GET', path)).json().status).toBe('PENDING');
    });

    it('can only be answered by its user, with their own address', async () => {
      const { path } = await prepareCheckout();
      const other = await createShopper(app);
      const theirs = other.session.headers;
      expect((await api('GET', path, undefined, theirs)).statusCode).toBe(404);
      expect((await confirm(path, other.addressId, theirs)).statusCode).toBe(404);
      expect((await api('POST', `${path}/reject`, {}, theirs)).statusCode).toBe(404);
      expect((await api('GET', '/me/agent-checkouts', undefined, theirs)).json().items).toEqual([]);
      expect((await confirm(path, other.addressId)).statusCode).toBe(404);
      const { cookie } = shopper.session;
      expect((await confirm(path, shopper.addressId, { cookie })).statusCode).toBe(403);
      expect(await prisma.order.count()).toBe(0);
    });

    it('can be rejected, replaced or left to expire, and is then settled', async () => {
      const { agent, path } = await prepareCheckout();
      expect((await api('POST', `${path}/reject`, {})).json().status).toBe('REJECTED');
      expect((await api('POST', `${path}/reject`, {})).statusCode).toBe(200);
      expect((await confirm(path)).statusCode).toBe(409);

      const second = await call<BeginCheckoutOutput>(agent, 'begin_checkout');
      const third = await call<BeginCheckoutOutput>(agent, 'begin_checkout');
      expect((await confirm(`/me/agent-checkouts/${second.checkoutId}`)).statusCode).toBe(409);
      await prisma.agentCheckout.update({
        where: { id: third.checkoutId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect((await confirm(`/me/agent-checkouts/${third.checkoutId}`)).statusCode).toBe(409);
      const list = (await api('GET', '/me/agent-checkouts')).json().items as AgentCheckout[];
      expect(list.map((item) => item.status)).toEqual(['EXPIRED', 'SUPERSEDED', 'REJECTED']);
      expect((await api('GET', '/cart')).json<Cart>().itemCount).toBe(2);
    });

    it('settles a race between confirming and rejecting', async () => {
      const { path } = await prepareCheckout();
      const [confirmed, rejected] = await Promise.all([
        confirm(path),
        api('POST', `${path}/reject`, {}),
      ]);
      expect([confirmed.statusCode, rejected.statusCode].sort()).toEqual([200, 409]);
      expect(await prisma.order.count()).toBe(confirmed.statusCode === 200 ? 1 : 0);
    });

    it('refuses an empty cart', async () => {
      const agent = await connect((await createToken()).token);
      expect(await callError(agent, 'begin_checkout')).toMatch(/cart is empty/);
    });
  });

  it('shows order status by number, for the user’s own orders only', async () => {
    const order = await placeOrder(app, shopper, shoe);
    const agent = await connect((await createToken(['orders:read'])).token);
    const ref = { orderNumber: order.orderNumber };
    expect(await call(agent, 'get_order_status', ref)).toMatchObject({
      checkoutStatus: null,
      order: { ...ref, status: 'PENDING_PAYMENT', total: { amount: 499_900 } },
    });
    expect(
      await callError(agent, 'get_order_status', { ...ref, checkoutId: randomUUID() }),
    ).toBeTruthy();

    const other = await createShopper(app);
    const intruder = await connect((await createToken(ALL_SCOPES, other.session.headers)).token);
    expect(await callError(intruder, 'get_order_status', ref)).toMatch(/NOT_FOUND/);
  });
});
