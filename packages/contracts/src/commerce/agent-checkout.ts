import { z } from 'zod';
import { VariantAttributesSchema } from '../catalog/product.js';
import { MoneySchema } from '../common/money.js';

export const AgentCheckoutStatusSchema = z.enum([
  /** Waiting for the user to confirm or reject. */
  'PENDING',
  /** Confirmed by the user; an order exists. */
  'CONFIRMED',
  'REJECTED',
  /** Replaced by a newer checkout. */
  'SUPERSEDED',
  /** Not answered in time. */
  'EXPIRED',
]);
export type AgentCheckoutStatus = z.infer<typeof AgentCheckoutStatusSchema>;

export const AgentCheckoutItemSchema = z
  .object({
    variantId: z.uuid(),
    productSlug: z.string(),
    productName: z.string(),
    variantName: z.string(),
    sku: z.string(),
    attributes: VariantAttributesSchema,
    imageUrl: z.string().nullable(),
    unitPrice: MoneySchema,
    quantity: z.number().int().min(1),
    lineTotal: MoneySchema,
  })
  .meta({ id: 'AgentCheckoutItem' });
export type AgentCheckoutItem = z.infer<typeof AgentCheckoutItemSchema>;

/** A checkout an agent prepared, for the user to review. Nothing is ordered or reserved yet. */
export const AgentCheckoutSchema = z
  .object({
    id: z.uuid(),
    status: AgentCheckoutStatusSchema,
    /** The access token the agent used. */
    agent: z.object({ tokenId: z.uuid(), name: z.string() }),
    items: z.array(AgentCheckoutItemSchema),
    itemCount: z.number().int().min(1),
    total: MoneySchema,
    expiresAt: z.iso.datetime(),
    /** Set once confirmed. */
    orderId: z.uuid().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'AgentCheckout' });
export type AgentCheckout = z.infer<typeof AgentCheckoutSchema>;

export const AgentCheckoutListResponseSchema = z
  .object({ items: z.array(AgentCheckoutSchema) })
  .meta({ id: 'AgentCheckoutListResponse' });
export type AgentCheckoutListResponse = z.infer<typeof AgentCheckoutListResponseSchema>;

export const AgentCheckoutListQuerySchema = z.object({
  /** Finds the checkout an order came from; empty when no agent was involved. */
  orderId: z.uuid().optional(),
});
export type AgentCheckoutListQuery = z.infer<typeof AgentCheckoutListQuerySchema>;

export const ConfirmAgentCheckoutRequestSchema = z
  .object({
    /** Chosen by the user, never by the agent. One of the user's saved addresses. */
    addressId: z.uuid(),
  })
  .meta({ id: 'ConfirmAgentCheckoutRequest' });
export type ConfirmAgentCheckoutRequest = z.infer<typeof ConfirmAgentCheckoutRequestSchema>;

export const AgentCheckoutIdParamSchema = z.uuid();
