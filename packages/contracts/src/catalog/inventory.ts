import { z } from 'zod';
import { AvailabilitySchema } from './product.js';

export const VariantInventorySchema = z
  .object({
    variantId: z.uuid(),
    sku: z.string(),
    availability: AvailabilitySchema,
    /** Exact units left, shown only when stock is low; otherwise null. */
    quantityRemaining: z.number().int().min(0).nullable(),
  })
  .meta({ id: 'VariantInventory' });
export type VariantInventory = z.infer<typeof VariantInventorySchema>;

export const VariantIdParamSchema = z.uuid();
