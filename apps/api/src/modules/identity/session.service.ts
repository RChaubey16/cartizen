import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { UserRole } from '@cartizen/contracts';
import { AppConfig } from '../../config/app-config.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AuthContext } from './auth-context.js';

export type IssuedSession = {
  /** The secret cookie value. Only its hash is stored. */
  token: string;
  csrfToken: string;
  expiresAt: Date;
};

export type ClientMetadata = { userAgent?: string | undefined; ipAddress?: string | undefined };

type CachedSession = {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  expiresAt: string;
};

const TOKEN_BYTES = 32;
/** base64url of 32 bytes. Anything else is rejected without a database lookup. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CACHE_TTL_SECONDS = 300;
/**
 * Builds the Redis key that caches a session lookup.
 *
 * @param tokenHash - The hash of the session token (never the token itself).
 * @returns The cache key.
 */
const cacheKey = (tokenHash: string) => `session:v1:${tokenHash}`;

/**
 * Opaque server-side sessions. The cookie holds a random token; the database
 * stores only its SHA-256 hash, so a database leak does not expose live sessions.
 * Lookups are cached in Redis for up to five minutes; revocation clears the cache.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly config: AppConfig,
  ) {}

  /**
   * Starts a new session for a user and removes that user's expired sessions.
   *
   * @param userId - The user the session belongs to.
   * @param client - User agent and IP, stored for the user's session list.
   * @returns The secret token, its CSRF token and the expiry time.
   */
  async create(userId: string, client: ClientMetadata): Promise<IssuedSession> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + this.config.env.SESSION_TTL_DAYS * 86_400_000);
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } }),
      this.prisma.session.create({
        data: {
          userId,
          tokenHash: hashToken(token),
          expiresAt,
          userAgent: client.userAgent?.slice(0, 512) ?? null,
          ipAddress: client.ipAddress ?? null,
        },
      }),
    ]);
    return { token, csrfToken: this.csrfTokenFor(token), expiresAt };
  }

  /**
   * Looks up the session for a cookie token. Expired, revoked and malformed
   * tokens resolve to null.
   *
   * @param token - The session token from the cookie.
   * @returns The authenticated caller, or null when the token is not a live session.
   */
  async resolve(token: string): Promise<AuthContext | null> {
    if (!TOKEN_PATTERN.test(token)) return null;
    const tokenHash = hashToken(token);

    let session: CachedSession | null | undefined = await this.cache.get<CachedSession>(
      cacheKey(tokenHash),
    );
    if (!session) {
      session = await this.load(tokenHash);
      if (!session) return null;
      const secondsLeft = Math.floor((Date.parse(session.expiresAt) - Date.now()) / 1000);
      if (secondsLeft > 0) {
        await this.cache.set(
          cacheKey(tokenHash),
          session,
          Math.min(CACHE_TTL_SECONDS, secondsLeft),
        );
      }
    }
    if (Date.parse(session.expiresAt) <= Date.now()) return null;

    const { expiresAt: _expiresAt, ...identity } = session;
    return { ...identity, tokenHash, csrfToken: this.csrfTokenFor(token) };
  }

  /**
   * Checks a submitted CSRF token against the one derived from the session, in constant time.
   *
   * @param auth - The authenticated caller.
   * @param submitted - The `x-csrf-token` header value, if any.
   * @returns True when the token matches.
   */
  verifyCsrfToken(auth: AuthContext, submitted: string | string[] | undefined): boolean {
    if (typeof submitted !== 'string') return false;
    const expected = Buffer.from(auth.csrfToken);
    const actual = Buffer.from(submitted);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  /**
   * Ends one session immediately.
   *
   * @param tokenHash - The hash of the session's token.
   * @returns Resolves once the session row and its cache entry are gone.
   */
  async revoke(tokenHash: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash } });
    await this.cache.delete(cacheKey(tokenHash));
  }

  /**
   * Ends all of a user's sessions, optionally keeping one (e.g. after a password change).
   *
   * @param userId - The user whose sessions end.
   * @param exceptSessionId - A session to keep, usually the caller's own.
   * @returns Resolves once the sessions and their cache entries are gone.
   */
  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<void> {
    const where = { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) };
    const sessions = await this.prisma.session.findMany({ where, select: { tokenHash: true } });
    await this.prisma.session.deleteMany({ where });
    await this.cache.delete(...sessions.map((session) => cacheKey(session.tokenHash)));
  }

  /**
   * Drops cached lookups for a user's sessions so a changed name or role
   * applies on the next request.
   *
   * @param userId - The user whose cached sessions are cleared.
   * @returns Resolves once the cache entries are deleted.
   */
  async forgetCachedSessions(userId: string): Promise<void> {
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      select: { tokenHash: true },
    });
    await this.cache.delete(...sessions.map((session) => cacheKey(session.tokenHash)));
  }

  /**
   * Derives the CSRF token for a session token with an HMAC keyed by AUTH_SECRET.
   *
   * @param token - The session token.
   * @returns The CSRF token (base64url).
   */
  private csrfTokenFor(token: string): string {
    return createHmac('sha256', this.config.env.AUTH_SECRET)
      .update(`csrf:${token}`)
      .digest('base64url');
  }

  /**
   * Loads a live session and its user from the database.
   *
   * @param tokenHash - The hash of the session token.
   * @returns The cacheable session, or null if none exists.
   */
  private async load(tokenHash: string): Promise<CachedSession | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        user: { select: { id: true, email: true, name: true, role: true } },
      },
    });
    if (!session) return null;
    return {
      sessionId: session.id,
      userId: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      expiresAt: session.expiresAt.toISOString(),
    };
  }
}

/**
 * Hashes a session token for storage and lookup.
 *
 * @param token - The secret session token.
 * @returns The SHA-256 digest, hex-encoded.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
