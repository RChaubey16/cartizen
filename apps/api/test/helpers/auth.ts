import type { SessionResponse } from '@cartizen/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PrismaClient } from '@cartizen/database';

export const SESSION_COOKIE = 'cartizen_session';
export const TEST_PASSWORD = 'correct horse battery staple';

export type TestSession = {
  userId: string;
  email: string;
  cookie: string;
  csrfToken: string;
  /** Headers for an authenticated request; includes the CSRF token. */
  headers: Record<string, string>;
};

let counter = 0;

/**
 * Makes an email address that is unique within the test run, so tests don't collide.
 *
 * @param prefix - The local-part prefix, e.g. "admin".
 * @returns An @example.com address.
 */
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}@example.com`;
}

/**
 * Reads the session cookie value from a response's Set-Cookie header.
 *
 * @param setCookie - The Set-Cookie header (one value or several).
 * @returns The session token, or undefined if the cookie was not set.
 */
export function sessionCookieFrom(setCookie: string | string[] | undefined): string | undefined {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const header of headers) {
    const match = new RegExp(`^${SESSION_COOKIE}=([^;]*)`).exec(header);
    if (match) return match[1];
  }
  return undefined;
}

/**
 * Registers a customer through the real API and returns a ready-to-use session.
 * Throws if registration fails.
 *
 * @param app - The test application.
 * @param options - Optional email, name and password; sensible defaults otherwise.
 * @returns The user id, email, cookie, CSRF token and headers for authenticated requests.
 */
export async function registerUser(
  app: NestFastifyApplication,
  options: { email?: string; name?: string; password?: string } = {},
): Promise<TestSession> {
  const email = options.email ?? uniqueEmail();
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email,
      password: options.password ?? TEST_PASSWORD,
      name: options.name ?? 'Test User',
    },
  });
  if (response.statusCode !== 201) {
    throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  }
  const body = response.json<SessionResponse>();
  const token = sessionCookieFrom(response.headers['set-cookie']);
  if (!token) throw new Error('register did not set a session cookie');
  const cookie = `${SESSION_COOKIE}=${token}`;
  return {
    userId: body.user.id,
    email,
    cookie,
    csrfToken: body.csrfToken,
    headers: { cookie, 'x-csrf-token': body.csrfToken },
  };
}

/**
 * Registers a user through the API, then promotes it to ADMIN directly in the database.
 *
 * @param app - The test application.
 * @param prisma - The test database client.
 * @returns The admin's session.
 */
export async function registerAdmin(
  app: NestFastifyApplication,
  prisma: PrismaClient,
): Promise<TestSession> {
  const session = await registerUser(app, { email: uniqueEmail('admin'), name: 'Admin' });
  await prisma.user.update({ where: { id: session.userId }, data: { role: 'ADMIN' } });
  return session;
}
