import { z } from 'zod';
import { AvailabilitySchema, VariantAttributesSchema } from '../catalog/product.js';
import { AgentCheckoutStatusSchema } from '../commerce/agent-checkout.js';
import { CartItemIssueSchema, MAX_CART_LINE_QUANTITY } from '../commerce/cart.js';
import { OrderStatusSchema } from '../commerce/order.js';
import { McpMoneySchema } from './tools.js';

/** Inputs and outputs of the MCP tools that act for a user and need an access token. */

const quantityInput = z.number().int().min(1).max(MAX_CART_LINE_QUANTITY);

// ─── Cart ───────────────────────────────────────────────────────────────────

export const McpNoInputSchema = z.strictObject({});

export const McpCartSchema = z.object({
  id: z.uuid().nullable(),
  items: z.array(
    z.object({
      itemId: z.uuid().describe('Pass to update_cart_item or remove_cart_item'),
      variantId: z.uuid(),
      productSlug: z.string(),
      productName: z.string(),
      variantName: z.string(),
      sku: z.string(),
      attributes: VariantAttributesSchema,
      quantity: z.number().int(),
      unitPrice: McpMoneySchema,
      lineTotal: McpMoneySchema,
      availability: AvailabilitySchema,
      issue: CartItemIssueSchema.nullable().describe('Why this line cannot be bought right now'),
    }),
  ),
  itemCount: z.number().int(),
  subtotal: McpMoneySchema.nullable().describe('Lines with an issue are left out'),
  checkoutReady: z.boolean().describe('True when begin_checkout can be used'),
});
export type McpCart = z.infer<typeof McpCartSchema>;

export const AddItemToCartInputSchema = z.strictObject({
  variantId: z.uuid().describe('Variant id from get_product_details (not the product id)'),
  quantity: quantityInput.default(1).describe('Added to any quantity already in the cart'),
});

export const UpdateCartItemInputSchema = z.strictObject({
  itemId: z.uuid().describe('itemId from get_cart'),
  quantity: quantityInput.describe('The new quantity, replacing the old one'),
});

export const RemoveCartItemInputSchema = z.strictObject({
  itemId: z.uuid().describe('itemId from get_cart'),
});

// ─── Checkout and orders ────────────────────────────────────────────────────

export const BeginCheckoutOutputSchema = z.object({
  checkoutId: z.uuid().describe('Pass to get_order_status to see whether the user confirmed'),
  status: AgentCheckoutStatusSchema,
  itemCount: z.number().int(),
  total: McpMoneySchema,
  expiresAt: z.iso.datetime(),
  confirmUrl: z.string().describe('Give this to the user: only they can confirm, signed in'),
  nextStep: z.string(),
});
export type BeginCheckoutOutput = z.infer<typeof BeginCheckoutOutputSchema>;

export const GetOrderStatusInputSchema = z
  .strictObject({
    orderNumber: z
      .string()
      .regex(/^CZ-\d{8}-[0-9A-Z]{6}$/, 'must look like CZ-20261219-7KQ4M2')
      .optional(),
    checkoutId: z.uuid().optional().describe('From begin_checkout'),
  })
  .refine(
    ({ orderNumber, checkoutId }) => (orderNumber === undefined) !== (checkoutId === undefined),
    {
      message: 'give either orderNumber or checkoutId, not both',
    },
  );
export type GetOrderStatusInput = z.infer<typeof GetOrderStatusInputSchema>;

export const GetOrderStatusOutputSchema = z.object({
  checkoutStatus: AgentCheckoutStatusSchema.nullable().describe('Null when asked by orderNumber'),
  order: z
    .object({
      orderNumber: z.string(),
      status: OrderStatusSchema,
      total: McpMoneySchema,
      items: z.array(
        z.object({
          productName: z.string(),
          variantName: z.string(),
          sku: z.string(),
          quantity: z.number().int(),
        }),
      ),
      placedAt: z.iso.datetime(),
      paymentDueBy: z.iso.datetime().nullable().describe('Set while the order is unpaid'),
    })
    .nullable()
    .describe('Null until the user confirms the checkout'),
});
export type GetOrderStatusOutput = z.infer<typeof GetOrderStatusOutputSchema>;
