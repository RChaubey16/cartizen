import { z } from 'zod';

/**
 * What an agent may do for the user. The catalogue tools are public, so they need no
 * scope.
 */
export const AccessTokenScopeSchema = z.enum([
  /** See and change the cart. */
  'cart:write',
  /** See the status of orders and prepared checkouts. */
  'orders:read',
  /** Prepare a checkout for the user to confirm. Never places an order. */
  'checkout:initiate',
]);
export type AccessTokenScope = z.infer<typeof AccessTokenScopeSchema>;

export const MAX_ACTIVE_ACCESS_TOKENS = 20;

export const CreateAccessTokenRequestSchema = z
  .object({
    /** Helps the user recognise it, e.g. "Claude on my laptop". */
    name: z.string().trim().min(1).max(100),
    scopes: z
      .array(AccessTokenScopeSchema)
      .min(1)
      .max(10)
      .transform((scopes) => [...new Set(scopes)]),
    expiresInDays: z.number().int().min(1).max(365).default(90),
  })
  .meta({ id: 'CreateAccessTokenRequest' });
export type CreateAccessTokenRequest = z.infer<typeof CreateAccessTokenRequestSchema>;

export const AccessTokenSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    /** First characters of the token, to recognise it. */
    prefix: z.string(),
    scopes: z.array(AccessTokenScopeSchema),
    status: z.enum(['ACTIVE', 'EXPIRED', 'REVOKED']),
    expiresAt: z.iso.datetime(),
    lastUsedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'AccessToken' });
export type AccessToken = z.infer<typeof AccessTokenSchema>;

export const CreatedAccessTokenSchema = AccessTokenSchema.extend({
  /** The secret. Shown only in this response; it can't be retrieved later. */
  token: z.string(),
}).meta({ id: 'CreatedAccessToken' });
export type CreatedAccessToken = z.infer<typeof CreatedAccessTokenSchema>;

export const AccessTokenListResponseSchema = z
  .object({ items: z.array(AccessTokenSchema) })
  .meta({ id: 'AccessTokenListResponse' });
export type AccessTokenListResponse = z.infer<typeof AccessTokenListResponseSchema>;

export const AccessTokenIdParamSchema = z.uuid();
