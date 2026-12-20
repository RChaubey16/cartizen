import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type AccessToken,
  AccessTokenScopeSchema,
  type CreateAccessTokenRequest,
  type CreatedAccessToken,
  MAX_ACTIVE_ACCESS_TOKENS,
} from '@cartizen/contracts';
import type { AccessToken as AccessTokenRow } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { AuditService } from '../audit/audit.service.js';
import type { AgentContext } from './agent-context.js';
import { hashToken } from './session.service.js';

/** The fixed start makes leaked tokens easy to recognise, also for secret scanners. */
const TOKEN_PREFIX = 'ctz_';
const TOKEN_PATTERN = /^ctz_[A-Za-z0-9_-]{43}$/;
const VISIBLE_LENGTH = TOKEN_PREFIX.length + 6;
/** lastUsedAt is updated at most this often, to avoid a write on every request. */
const LAST_USED_PRECISION_MS = 60_000;

/**
 * Personal access tokens, which let AI agents act for a user through MCP. They are never
 * accepted by the REST API, so an agent can't create tokens or confirm its own checkouts.
 * Only hashes are stored, and every use reads the database, so revoking works at once.
 */
@Injectable()
export class AccessTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Creates a token. The secret is only available in this result. Throws CONFLICT when
   * the user already has the maximum number of active tokens.
   *
   * @param actor - The signed-in user.
   * @param input - The name, scopes and lifetime.
   * @returns The token's details and the secret.
   */
  async create(actor: Actor, input: CreateAccessTokenRequest): Promise<CreatedAccessToken> {
    const { userId } = actor;
    const token = TOKEN_PREFIX + randomBytes(32).toString('base64url');
    const row = await this.prisma.$transaction(async (tx) => {
      // Serializes creation per user, so the limit can't be passed by parallel requests.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const active = await tx.accessToken.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      });
      if (active >= MAX_ACTIVE_ACCESS_TOKENS) {
        throw AppException.conflict(
          `You can have at most ${MAX_ACTIVE_ACCESS_TOKENS} active access tokens`,
        );
      }
      const created = await tx.accessToken.create({
        data: {
          userId,
          name: input.name,
          scopes: input.scopes,
          tokenHash: hashToken(token),
          tokenPrefix: token.slice(0, VISIBLE_LENGTH),
          expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000),
        },
      });
      await this.audit.record(tx, actor, {
        action: 'access_token.create',
        entityType: 'access_token',
        entityId: created.id,
        entityLabel: input.name,
        metadata: { scopes: input.scopes, expiresInDays: input.expiresInDays },
      });
      return created;
    });
    return { ...toAccessToken(row), token };
  }

  /**
   * Lists the user's tokens, newest first, including the latest expired and revoked ones.
   *
   * @param userId - The owner.
   * @returns At most 100 tokens, without secrets.
   */
  async list(userId: string): Promise<AccessToken[]> {
    const rows = await this.prisma.accessToken.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return rows.map(toAccessToken);
  }

  /**
   * Revokes a token immediately. Revoking it again does nothing. Throws NOT_FOUND when the
   * token doesn't exist or belongs to someone else.
   *
   * @param actor - The signed-in user.
   * @param tokenId - The token's id.
   * @returns Resolves once the token no longer works.
   */
  async revoke(actor: Actor, tokenId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const where = { id: tokenId, userId: actor.userId };
      const token = await tx.accessToken.findFirst({ where, select: { name: true } });
      if (!token) throw AppException.notFound('Access token not found');
      const { count } = await tx.accessToken.updateMany({
        where: { ...where, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) return;
      await this.audit.record(tx, actor, {
        action: 'access_token.revoke',
        entityType: 'access_token',
        entityId: tokenId,
        entityLabel: token.name,
      });
    });
  }

  /**
   * Looks up the agent behind a token and notes that the token was used.
   *
   * @param token - The secret from the Authorization header.
   * @param requestId - The current request's id.
   * @returns The agent, or null when the token is malformed, unknown, expired or revoked.
   */
  async resolve(token: string, requestId: string): Promise<AgentContext | null> {
    if (!TOKEN_PATTERN.test(token)) return null;
    const row = await this.prisma.accessToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    const now = Date.now();
    if (!row || row.revokedAt || row.expiresAt.getTime() <= now) return null;
    if (!row.lastUsedAt || now - row.lastUsedAt.getTime() > LAST_USED_PRECISION_MS) {
      await this.prisma.accessToken.updateMany({
        where: { id: row.id },
        data: { lastUsedAt: new Date(now) },
      });
    }
    return {
      userId: row.userId,
      tokenId: row.id,
      tokenName: row.name,
      scopes: parseScopes(row.scopes),
      requestId,
    };
  }
}

/**
 * Keeps the scopes this version knows, so a retired scope in the database grants nothing.
 *
 * @param scopes - The stored scope names.
 * @returns The valid scopes.
 */
function parseScopes(scopes: readonly string[]): AccessToken['scopes'] {
  return scopes.flatMap((scope) => AccessTokenScopeSchema.safeParse(scope).data ?? []);
}

/**
 * Maps a token row to its public details. Never includes the hash.
 *
 * @param row - The token row.
 * @returns The details shown to the owner.
 */
function toAccessToken(row: AccessTokenRow): AccessToken {
  const expired = row.expiresAt.getTime() <= Date.now();
  return {
    id: row.id,
    name: row.name,
    prefix: row.tokenPrefix,
    scopes: parseScopes(row.scopes),
    status: row.revokedAt ? 'REVOKED' : expired ? 'EXPIRED' : 'ACTIVE',
    expiresAt: row.expiresAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
