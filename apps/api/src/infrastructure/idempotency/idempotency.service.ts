import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';

/** How long a key's stored result is replayed. After that the key can be reused. */
const KEY_TTL_MS = 24 * 60 * 60 * 1000;

/** A stored result to send again for a repeated request. */
export type StoredResponse<T> = { status: number; body: T };

type KeyRef = { userId: string; scope: string; key: string };

/**
 * Stores the outcome of idempotent requests (e.g. checkout) so a retry with the
 * same key returns the original result instead of acting twice.
 *
 * Callers use it inside the same transaction as the work: look the key up
 * first, do the work, then save the result. Only successful results are
 * stored, so a failed request (which rolled back) can simply be retried. The
 * caller must serialize requests per user (checkout locks the cart) so two
 * concurrent retries can't both miss the lookup.
 */
@Injectable()
export class IdempotencyService {
  /**
   * Looks up a key's stored result. Expired entries are deleted and count as
   * absent. Throws CONFLICT when the key was used before with a different request.
   *
   * @param tx - The open transaction doing the work.
   * @param ref - The user, scope (e.g. "checkout") and client-chosen key.
   * @param requestHash - The hash of this request, from hashRequest().
   * @returns The stored result to replay, or null when the request is new.
   */
  async find<T>(
    tx: Prisma.TransactionClient,
    ref: KeyRef,
    requestHash: string,
  ): Promise<StoredResponse<T> | null> {
    const where = { userId_scope_key: { userId: ref.userId, scope: ref.scope, key: ref.key } };
    const existing = await tx.idempotencyKey.findUnique({ where });
    if (!existing) return null;
    if (existing.expiresAt <= new Date()) {
      await tx.idempotencyKey.delete({ where });
      return null;
    }
    if (existing.requestHash !== requestHash) {
      throw AppException.conflict(
        'This Idempotency-Key was already used for a different request; use a new key',
      );
    }
    return { status: existing.responseStatus, body: existing.responseBody as T };
  }

  /**
   * Stores a successful result for the key, inside the transaction that produced it.
   *
   * @param tx - The open transaction doing the work.
   * @param ref - The user, scope and key.
   * @param requestHash - The hash of the request.
   * @param response - The HTTP status and body to replay later.
   * @param resourceId - The id of what the request created, e.g. the order.
   * @returns Resolves once the result is stored.
   */
  async save(
    tx: Prisma.TransactionClient,
    ref: KeyRef,
    requestHash: string,
    response: StoredResponse<Prisma.InputJsonValue>,
    resourceId: string | null,
  ): Promise<void> {
    await tx.idempotencyKey.create({
      data: {
        ...ref,
        requestHash,
        responseStatus: response.status,
        responseBody: response.body,
        resourceId,
        expiresAt: new Date(Date.now() + KEY_TTL_MS),
      },
    });
  }

  /**
   * Hashes a request body for comparison. Key order doesn't matter.
   *
   * @param body - The validated request body.
   * @returns The SHA-256 digest of its canonical JSON, hex-encoded.
   */
  hashRequest(body: unknown): string {
    return createHash('sha256').update(canonicalJson(body)).digest('hex');
  }
}

/**
 * Serializes a value to JSON with object keys sorted, so equal values always
 * produce the same string.
 *
 * @param value - Any JSON-compatible value.
 * @returns The canonical JSON text.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
