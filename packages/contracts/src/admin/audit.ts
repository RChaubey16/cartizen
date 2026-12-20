import { z } from 'zod';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';

export const AuditLogEntrySchema = z
  .object({
    id: z.uuid(),
    action: z.string(),
    entityType: z.string(),
    entityId: z.string(),
    /** What it was called at the time, e.g. a product name; null when there is no name. */
    entityLabel: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    /** Null for system actions (e.g. the admin CLI) or when the user was deleted. */
    actor: z.object({ id: z.uuid(), name: z.string(), email: z.string() }).nullable(),
    /** The AI agent that acted for `actor`, by its access token; null when a person acted. */
    agent: z.object({ tokenId: z.uuid(), name: z.string() }).nullable(),
    requestId: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'AuditLogEntry' });
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const AuditLogQuerySchema = PaginationQuerySchema.extend({
  entityType: z.string().trim().min(1).max(50).optional(),
  entityId: z.string().trim().min(1).max(100).optional(),
  actorId: z.uuid().optional(),
  /** Only actions by AI agents (true) or by people and the system (false). */
  byAgent: z.stringbool().optional(),
});
export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;

export const AuditLogListResponseSchema = paginatedResponseSchema(AuditLogEntrySchema).meta({
  id: 'AuditLogListResponse',
});
export type AuditLogListResponse = z.infer<typeof AuditLogListResponseSchema>;
