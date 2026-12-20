import { Injectable } from '@nestjs/common';
import type { AuditLogEntry, AuditLogQuery, Paginated } from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from './actor.js';

export type AuditEntryInput = {
  action: string;
  entityType: string;
  entityId: string;
  /** What people call the entity right now, e.g. a product name or order number. */
  entityLabel?: string;
  /** Small, non-secret context: changed field names, old/new values. Never passwords or tokens. */
  metadata?: Prisma.InputJsonObject;
};

/** Append-only record of sensitive actions. There is no update or delete. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records an action. Pass the open transaction so the entry commits or rolls
   * back together with the change it describes. When an agent acted for the user, its
   * token's id and current name are recorded too.
   *
   * @param db - The transaction (or client) to write with.
   * @param actor - Who acted, and the request id.
   * @param entry - What happened, to which entity.
   * @returns Resolves once the entry is written.
   */
  async record(db: Prisma.TransactionClient, actor: Actor, entry: AuditEntryInput): Promise<void> {
    await db.auditLog.create({
      data: {
        actorId: actor.userId,
        requestId: actor.requestId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        entityLabel: entry.entityLabel ?? null,
        agentTokenId: actor.agent?.tokenId ?? null,
        agentName: actor.agent?.name ?? null,
        metadata: entry.metadata ?? {},
      },
    });
  }

  /**
   * Lists audit entries, newest first, optionally filtered by entity, actor or agents.
   *
   * @param query - Filters and pagination.
   * @returns One page of entries with the total count.
   */
  async list(query: AuditLogQuery): Promise<Paginated<AuditLogEntry>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.byAgent === undefined
        ? {}
        : { agentTokenId: query.byAgent ? { not: null } : null }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        entityLabel: row.entityLabel,
        metadata: (row.metadata ?? {}) as Record<string, unknown>,
        actor: row.actor,
        agent: row.agentTokenId
          ? { tokenId: row.agentTokenId, name: row.agentName ?? 'AI agent' }
          : null,
        requestId: row.requestId,
        createdAt: row.createdAt.toISOString(),
      })),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }
}
