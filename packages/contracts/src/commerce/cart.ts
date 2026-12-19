import { z } from 'zod';
import {
  AvailabilitySchema,
  ProductImageSchema,
  VariantAttributesSchema,
} from '../catalog/product.js';
import { MoneySchema } from '../common/money.js';

export const MAX_CART_LINE_QUANTITY = 10;
export const MAX_CART_LINES = 50;

/** Why a cart line can't be bought right now. Lines with an issue are left out of the totals. */
export const CartItemIssueSchema = z.enum([
  /** The product or variant is no longer for sale. */
  'UNAVAILABLE',
  /** Fewer units are in stock than the line asks for. */
  'INSUFFICIENT_STOCK',
]);
export type CartItemIssue = z.infer<typeof CartItemIssueSchema>;

export const CartItemSchema = z
  .object({
    id: z.uuid(),
    variantId: z.uuid(),
    productId: z.uuid(),
    productSlug: z.string(),
    productName: z.string(),
    variantName: z.string(),
    sku: z.string(),
    attributes: VariantAttributesSchema,
    image: ProductImageSchema.nullable(),
    /** Current price, read live; never stored in the cart. */
    unitPrice: MoneySchema,
    quantity: z.number().int().min(1),
    lineTotal: MoneySchema,
    availability: AvailabilitySchema,
    /** Only shown when stock is low. */
    quantityRemaining: z.number().int().nullable(),
    issue: CartItemIssueSchema.nullable(),
  })
  .meta({ id: 'CartItem' });
export type CartItem = z.infer<typeof CartItemSchema>;

export const CartSchema = z
  .object({
    /** Null until the first item is added. */
    id: z.uuid().nullable(),
    items: z.array(CartItemSchema),
    /** Units across lines without issues. */
    itemCount: z.number().int().min(0),
    /** Sum of lines without issues; null for an empty cart. */
    subtotal: MoneySchema.nullable(),
    /** True when the cart has items and none of them has an issue. */
    checkoutReady: z.boolean(),
  })
  .meta({ id: 'Cart' });
export type Cart = z.infer<typeof CartSchema>;

export const AddCartItemRequestSchema = z
  .object({
    variantId: z.uuid(),
    /** Added to any quantity already in the cart for this variant. */
    quantity: z.number().int().min(1).max(MAX_CART_LINE_QUANTITY).default(1),
  })
  .meta({ id: 'AddCartItemRequest' });
export type AddCartItemRequest = z.infer<typeof AddCartItemRequestSchema>;

export const UpdateCartItemRequestSchema = z
  .object({ quantity: z.number().int().min(1).max(MAX_CART_LINE_QUANTITY) })
  .meta({ id: 'UpdateCartItemRequest' });
export type UpdateCartItemRequest = z.infer<typeof UpdateCartItemRequestSchema>;

export const CartItemIdParamSchema = z.uuid();
