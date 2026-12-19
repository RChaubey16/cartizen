// Loads @fastify/cookie's request/reply type augmentation (cookies, setCookie, clearCookie).
import type {} from '@fastify/cookie';
import type { CurrentUser, UserRole } from '@cartizen/contracts';

/** The authenticated caller, attached to the request by AuthGuard. */
export type AuthContext = {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  sessionId: string;
  /** SHA-256 of the session token; identifies the session without the secret. */
  tokenHash: string;
  /** The CSRF token the client must echo in `x-csrf-token` on state-changing requests. */
  csrfToken: string;
};

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

type UserRecord = { id: string; email: string; name: string; role: UserRole; createdAt: Date };

/**
 * Maps a user row to its public shape. Never includes the password hash.
 *
 * @param user - The user row.
 * @returns The user as returned by the API.
 */
export function toCurrentUser(user: UserRecord): CurrentUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
