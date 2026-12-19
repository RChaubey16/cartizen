import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { registerUser, TEST_PASSWORD, type TestSession } from './helpers/auth.js';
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

describe('Me API (integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;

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
  });

  const addAddress = async (session: TestSession, body: Record<string, unknown> = {}) => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/me/addresses',
      headers: session.headers,
      payload: { ...address, ...body },
    });
    expect(response.statusCode).toBe(201);
    return response.json<{ id: string; isDefault: boolean }>();
  };

  const listAddresses = async (session: TestSession) =>
    (
      await app.inject({ method: 'GET', url: '/api/v1/me/addresses', headers: session.headers })
    ).json<{ items: { id: string; isDefault: boolean }[] }>().items;

  describe('profile', () => {
    it('requires a session', async () => {
      expect((await app.inject({ method: 'GET', url: '/api/v1/me' })).statusCode).toBe(401);
    });

    it('returns and updates the profile', async () => {
      const session = await registerUser(app, { name: 'Old Name' });
      const updated = await app.inject({
        method: 'PATCH',
        url: '/api/v1/me',
        headers: session.headers,
        payload: { name: '  New Name ' },
      });
      expect(updated.statusCode).toBe(200);
      expect(updated.json().name).toBe('New Name');

      // The cached session is refreshed, so /auth/session shows the new name immediately.
      const current = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: session.headers,
      });
      expect(current.json().user.name).toBe('New Name');
    });

    it('cannot change email or role', async () => {
      const session = await registerUser(app);
      const response = await app.inject({
        method: 'PATCH',
        url: '/api/v1/me',
        headers: session.headers,
        payload: { name: 'X', role: 'ADMIN', email: 'x@example.com' },
      });
      expect(response.json()).toMatchObject({ role: 'CUSTOMER', email: session.email });
    });
  });

  describe('password change', () => {
    it('checks the current password', async () => {
      const session = await registerUser(app);
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/me/password',
        headers: session.headers,
        payload: { currentPassword: 'not my password', newPassword: 'a brand new password' },
      });
      expect(response.statusCode).toBe(401);
    });

    it('signs out other sessions but keeps this one', async () => {
      const session = await registerUser(app);
      const otherLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: session.email, password: TEST_PASSWORD },
      });
      const otherCookie = String(otherLogin.headers['set-cookie']).split(';')[0] ?? '';

      const change = await app.inject({
        method: 'POST',
        url: '/api/v1/me/password',
        headers: session.headers,
        payload: { currentPassword: TEST_PASSWORD, newPassword: 'a brand new password' },
      });
      expect(change.statusCode).toBe(204);

      const me = (cookie: string) =>
        app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });
      expect((await me(session.cookie)).statusCode).toBe(200);
      expect((await me(otherCookie)).statusCode).toBe(401);

      const login = (password: string) =>
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: session.email, password },
        });
      expect((await login(TEST_PASSWORD)).statusCode).toBe(401);
      expect((await login('a brand new password')).statusCode).toBe(200);
    });
  });

  describe('addresses', () => {
    it('makes the first address the default', async () => {
      const session = await registerUser(app);
      const first = await addAddress(session);
      const second = await addAddress(session, { label: 'Office' });
      expect(first.isDefault).toBe(true);
      expect(second.isDefault).toBe(false);
    });

    it('keeps exactly one default when switching', async () => {
      const session = await registerUser(app);
      const first = await addAddress(session);
      const second = await addAddress(session);
      const response = await app.inject({
        method: 'PATCH',
        url: `/api/v1/me/addresses/${second.id}`,
        headers: session.headers,
        payload: { isDefault: true },
      });
      expect(response.json().isDefault).toBe(true);
      const items = await listAddresses(session);
      expect(items.map((item) => [item.id, item.isDefault])).toEqual([
        [second.id, true],
        [first.id, false],
      ]);
    });

    it('promotes another address when the default is deleted', async () => {
      const session = await registerUser(app);
      const first = await addAddress(session);
      const second = await addAddress(session);
      const response = await app.inject({
        method: 'DELETE',
        url: `/api/v1/me/addresses/${first.id}`,
        headers: session.headers,
      });
      expect(response.statusCode).toBe(204);
      expect(await listAddresses(session)).toEqual([
        expect.objectContaining({ id: second.id, isDefault: true }),
      ]);
    });

    it('keeps one default under concurrent creates', async () => {
      const session = await registerUser(app);
      await Promise.all(Array.from({ length: 5 }, () => addAddress(session, { isDefault: true })));
      const items = await listAddresses(session);
      expect(items).toHaveLength(5);
      expect(items.filter((item) => item.isDefault)).toHaveLength(1);
    });

    it("never exposes or changes another user's addresses", async () => {
      const alice = await registerUser(app);
      const bob = await registerUser(app);
      const aliceAddress = await addAddress(alice);

      for (const [method, payload] of [
        ['GET', undefined],
        ['PATCH', { city: 'Pune' }],
        ['DELETE', undefined],
      ] as const) {
        const response = await app.inject({
          method,
          url: `/api/v1/me/addresses/${aliceAddress.id}`,
          headers: bob.headers,
          ...(payload ? { payload } : {}),
        });
        expect(response.statusCode).toBe(404);
      }
      expect(await listAddresses(bob)).toEqual([]);
      const stored = await prisma.address.findUniqueOrThrow({ where: { id: aliceAddress.id } });
      expect(stored.city).toBe('Bengaluru');
    });

    it('validates input and ids', async () => {
      const session = await registerUser(app);
      const invalid = await app.inject({
        method: 'POST',
        url: '/api/v1/me/addresses',
        headers: session.headers,
        payload: { ...address, phone: 'nope' },
      });
      expect(invalid.statusCode).toBe(400);
      const badId = await app.inject({
        method: 'GET',
        url: '/api/v1/me/addresses/not-a-uuid',
        headers: session.headers,
      });
      expect(badId.statusCode).toBe(400);
    });

    it('caps the number of addresses', async () => {
      const session = await registerUser(app);
      await prisma.address.createMany({
        data: Array.from({ length: 20 }, (_, i) => ({
          ...address,
          userId: session.userId,
          isDefault: i === 0,
        })),
      });
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/me/addresses',
        headers: session.headers,
        payload: address,
      });
      expect(response.statusCode).toBe(409);
    });

    it('enforces one default per user in the database too', async () => {
      const session = await registerUser(app);
      await addAddress(session);
      await expect(
        prisma.address.create({ data: { ...address, userId: session.userId, isDefault: true } }),
      ).rejects.toThrow();
    });
  });
});
