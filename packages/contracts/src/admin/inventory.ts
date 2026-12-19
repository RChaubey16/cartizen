import { z } from 'zod';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';
import { MAX_STOCK_QUANTITY } from './catalog.js';

/** Reasons an admin can give for a manual stock change. */
export const ManualAdjustmentReasonSchema = z.enum([
  'RESTOCK',
  'CORRECTION',
  'DAMAGE',
  'RETURN',
  'OTHER',
]);
export type ManualAdjustmentReason = z.infer<typeof ManualAdjustmentReasonSchema>;

/** Every reason in stock history, including movements made by orders. */
export const InventoryAdjustmentReasonSchema = z.enum([
  ...ManualAdjustmentReasonSchema.options,
  'ORDER_PLACED',
  'ORDER_RELEASED',
]);
export type InventoryAdjustmentReason = z.infer<typeof InventoryAdjustmentReasonSchema>;

export const CreateInventoryAdjustmentRequestSchema = z
  .object({
    /** Units to add (positive) or remove (negative). Stock can never go below zero. */
    delta: z
      .number()
      .int()
      .min(-MAX_STOCK_QUANTITY)
      .max(MAX_STOCK_QUANTITY)
      .refine((value) => value !== 0, 'must not be zero'),
    reason: ManualAdjustmentReasonSchema,
    note: z.string().trim().max(500).optional(),
  })
  .meta({ id: 'CreateInventoryAdjustmentRequest' });
export type CreateInventoryAdjustmentRequest = z.infer<
  typeof CreateInventoryAdjustmentRequestSchema
>;

export const InventoryAdjustmentSchema = z
  .object({
    id: z.uuid(),
    variantId: z.uuid(),
    delta: z.number().int(),
    quantityAfter: z.number().int().min(0),
    reason: InventoryAdjustmentReasonSchema,
    note: z.string().nullable(),
    /** The order behind ORDER_PLACED / ORDER_RELEASED movements. */
    orderId: z.uuid().nullable(),
    /** Null for system actions, or when the acting user has since been deleted. */
    actor: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'InventoryAdjustment' });
export type InventoryAdjustment = z.infer<typeof InventoryAdjustmentSchema>;

export const InventoryAdjustmentListQuerySchema = PaginationQuerySchema;

export const InventoryAdjustmentListResponseSchema = paginatedResponseSchema(
  InventoryAdjustmentSchema,
).meta({ id: 'InventoryAdjustmentListResponse' });
export type InventoryAdjustmentListResponse = z.infer<typeof InventoryAdjustmentListResponseSchema>;
