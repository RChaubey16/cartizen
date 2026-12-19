import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';
import { createTestApp, TEST_ALLOWED_ORIGIN } from './helpers/create-test-app.js';
import { createTestPrisma, resetDatabase } from './helpers/database.js';
import {
  registerUser,
  SESSION_COOKIE,
  sessionCookieFrom,
  TEST_PASSWORD,
  uniqueEmail,
} from './helpers/auth.js';

describe('Auth API (integration)', () => {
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
    // Rate-limit counters live in Redis; clear them so tests stay independent.
    const { RedisService } = await import('../src/infrastructure/redis/redis.service.js');
    await app.get(RedisService).client.flushdb();
  });

  describe('POST /auth/register', () => {
    it('creates a customer, sets an HttpOnly session cookie and returns a CSRF token', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: ' Priya@Example.com ', password: TEST_PASSWORD, name: 'Priya' },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json();
      expect(body.user).toMatchObject({
        email: 'priya@example.com',
        name: 'Priya',
        role: 'CUSTOMER',
      });
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(typeof body.csrfToken).toBe('string');

      const setCookie = String(response.headers['set-cookie']);
      expect(setCookie).toContain(`${SESSION_COOKIE}=`);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Path=\//);

      const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'priya@example.com' } });
      expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('stores only a hash of the session token', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: uniqueEmail(), password: TEST_PASSWORD, name: 'A' },
      });
      const token = sessionCookieFrom(response.headers['set-cookie']);
      const sessions = await prisma.session.findMany();
      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.tokenHash).not.toBe(token);
      expect(sessions[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('rejects a duplicate email, ignoring case', async () => {
      await registerUser(app, { email: 'dup@example.com' });
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'DUP@example.com', password: TEST_PASSWORD, name: 'B' },
      });
      expect(response.statusCode).toBe(409);
      expect(response.json().error.code).toBe('CONFLICT');
    });

    it('validates the payload', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'not-an-email', password: 'short', name: '' },
      });
      expect(response.statusCode).toBe(400);
      const paths = response.json().error.details.map((d: { path: string }) => d.path);
      expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'name']));
    });

    it('ignores a client-supplied role', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: uniqueEmail(), password: TEST_PASSWORD, name: 'Eve', role: 'ADMIN' },
      });
      expect(response.statusCode).toBe(201);
      expect(response.json().user.role).toBe('CUSTOMER');
    });
  });

  describe('POST /auth/login', () => {
    it('signs in with the right password', async () => {
      await registerUser(app, { email: 'login@example.com' });
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'Login@Example.com', password: TEST_PASSWORD },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().user.email).toBe('login@example.com');
      expect(sessionCookieFrom(response.headers['set-cookie'])).toBeDefined();
    });

    it('gives the same error for a wrong password and an unknown email', async () => {
      await registerUser(app, { email: 'known@example.com' });
      const wrongPassword = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'known@example.com', password: 'wrong password!' },
      });
      const unknownEmail = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'unknown@example.com', password: 'wrong password!' },
      });
      expect(wrongPassword.statusCode).toBe(401);
      expect(unknownEmail.statusCode).toBe(401);
      expect(wrongPassword.json().error.message).toBe(unknownEmail.json().error.message);
      expect(wrongPassword.headers['set-cookie']).toBeUndefined();
    });

    it('rate-limits repeated attempts for one email', async () => {
      const attempt = () =>
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: 'target@example.com', password: 'guess guess guess' },
        });
      for (let i = 0; i < 10; i += 1) {
        expect((await attempt()).statusCode).toBe(401);
      }
      const limited = await attempt();
      expect(limited.statusCode).toBe(429);
      expect(limited.json().error.code).toBe('RATE_LIMITED');
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('sessions', () => {
    it('GET /auth/session returns the user and CSRF token', async () => {
      const session = await registerUser(app, { name: 'Sam' });
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: { cookie: session.cookie },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        user: expect.objectContaining({ id: session.userId, name: 'Sam' }),
        csrfToken: session.csrfToken,
      });
    });

    it('requires a session', async () => {
      const missing = await app.inject({ method: 'GET', url: '/api/v1/auth/session' });
      const forged = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: { cookie: `${SESSION_COOKIE}=${'A'.repeat(43)}` },
      });
      expect(missing.statusCode).toBe(401);
      expect(forged.statusCode).toBe(401);
      expect(missing.json().error.code).toBe('UNAUTHORIZED');
    });

    it('rejects expired sessions', async () => {
      const session = await registerUser(app);
      await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      // Lookups are cached for up to five minutes; drop the cache to read the new expiry.
      const { RedisService } = await import('../src/infrastructure/redis/redis.service.js');
      await app.get(RedisService).client.flushdb();
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: { cookie: session.cookie },
      });
      expect(response.statusCode).toBe(401);
    });

    it('logout revokes the session and clears the cookie', async () => {
      const session = await registerUser(app);
      const logout = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: session.headers,
      });
      expect(logout.statusCode).toBe(204);
      expect(String(logout.headers['set-cookie'])).toMatch(new RegExp(`${SESSION_COOKIE}=;`));

      const after = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: { cookie: session.cookie },
      });
      expect(after.statusCode).toBe(401);
      expect(await prisma.session.count()).toBe(0);
    });
  });

  describe('CSRF protection', () => {
    it('rejects state-changing requests without the CSRF token', async () => {
      const session = await registerUser(app);
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: { cookie: session.cookie },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.message).toMatch(/CSRF/);
    });

    it("rejects another session's CSRF token", async () => {
      const alice = await registerUser(app);
      const bob = await registerUser(app);
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: { cookie: alice.cookie, 'x-csrf-token': bob.csrfToken },
      });
      expect(response.statusCode).toBe(403);
    });

    it('blocks cross-origin writes, even to public routes', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: 'https://evil.example' },
        payload: { email: 'a@example.com', password: 'whatever' },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('FORBIDDEN');
    });

    it('allows writes from the configured web origin', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        headers: { origin: TEST_ALLOWED_ORIGIN },
        payload: { email: uniqueEmail(), password: TEST_PASSWORD, name: 'A' },
      });
      expect(response.statusCode).toBe(201);
    });
  });

  it('keeps public catalogue routes open', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/categories' });
    expect(response.statusCode).toBe(200);
  });
});
