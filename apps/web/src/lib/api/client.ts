import type { SessionResponse } from '@cartizen/contracts';
import { ApiError, requestJson } from './error';

/** Empty in production, where the API shares the shop's host. */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

let session: Promise<SessionResponse | null> | undefined;

/**
 * Finds out who is signed in. The answer is remembered, because every write needs its CSRF
 * token; call forgetSession after signing in or out.
 *
 * @returns The session, or null for an anonymous visitor.
 */
export function loadSession(): Promise<SessionResponse | null> {
  session ??= api<SessionResponse>('GET', '/auth/session').catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null;
    session = undefined; // a passing failure must not look like "signed out"
    throw error;
  });
  return session;
}

/**
 * Makes the next loadSession ask the API again.
 *
 * @returns Nothing; the remembered session is dropped.
 */
export function forgetSession(): void {
  session = undefined;
}

/**
 * Keeps the session that signing in returned, so it needs no extra request.
 *
 * @param current - The new session.
 * @returns Nothing; later writes use its CSRF token.
 */
export function rememberSession(current: SessionResponse): void {
  session = Promise.resolve(current);
}

/**
 * Calls the API from the browser with the visitor's cookies, adding the CSRF token to
 * writes. Throws ApiError on failure.
 *
 * @param method - The HTTP method.
 * @param path - The path under /api/v1.
 * @param body - The JSON body, if any.
 * @param headers - Extra headers, e.g. an idempotency key.
 * @returns The parsed answer.
 */
export async function api<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const csrfToken = method === 'GET' ? undefined : (await loadSession())?.csrfToken;
  return requestJson<T>(`${API_URL}/api/v1${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
