import { z } from 'zod';
import { VariantAttributesSchema } from '../catalog/product.js';
import { MoneySchema } from '../common/money.js';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';

export const OrderStatusSchema = z.enum([
  'PENDING_PAYMENT',
  'PAID',
  'FULFILLED',
  'CANCELLED',
  'EXPIRED',
  'REFUNDED',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

/** The address as it was at checkout. */
export const ShippingAddressSchema = z
  .object({
    recipientName: z.string(),
    phone: z.string(),
    line1: z.string(),
    line2: z.string().nullable(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
    country: z.string(),
  })
  .meta({ id: 'ShippingAddress' });
export type ShippingAddress = z.infer<typeof ShippingAddressSchema>;

export const OrderItemSchema = z
  .object({
    id: z.uuid(),
    variantId: z.uuid(),
    productId: z.uuid(),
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
  .meta({ id: 'OrderItem' });
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const OrderEventSchema = z
  .object({
    fromStatus: OrderStatusSchema.nullable(),
    toStatus: OrderStatusSchema,
    reason: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'OrderEvent' });
export type OrderEvent = z.infer<typeof OrderEventSchema>;

const orderFields = {
  id: z.uuid(),
  /** Customer-facing reference, e.g. "CZ-20261219-7KQ4M2". */
  orderNumber: z.string(),
  status: OrderStatusSchema,
  itemCount: z.number().int().min(1),
  total: MoneySchema,
  placedAt: z.iso.datetime(),
};

export const OrderSummarySchema = z
  .object({ ...orderFields, imageUrl: z.string().nullable() })
  .meta({ id: 'OrderSummary' });
export type OrderSummary = z.infer<typeof OrderSummarySchema>;

export const OrderSchema = z
  .object({
    ...orderFields,
    items: z.array(OrderItemSchema),
    subtotal: MoneySchema,
    shipping: MoneySchema,
    shippingAddress: ShippingAddressSchema,
    /** When an unpaid order lapses; null once it is no longer awaiting payment. */
    expiresAt: z.iso.datetime().nullable(),
    paidAt: z.iso.datetime().nullable(),
    fulfilledAt: z.iso.datetime().nullable(),
    cancelledAt: z.iso.datetime().nullable(),
    events: z.array(OrderEventSchema),
  })
  .meta({ id: 'Order' });
export type Order = z.infer<typeof OrderSchema>;

export const OrderListQuerySchema = PaginationQuerySchema.extend({
  status: OrderStatusSchema.optional(),
});
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;

export const OrderListResponseSchema = paginatedResponseSchema(OrderSummarySchema).meta({
  id: 'OrderListResponse',
});
export type OrderListResponse = z.infer<typeof OrderListResponseSchema>;

export const OrderIdParamSchema = z.uuid();

// ─── Checkout ───────────────────────────────────────────────────────────────

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
export const IDEMPOTENT_REPLAY_HEADER = 'idempotent-replayed';

/** A client-chosen key, e.g. a UUID, sent as the `Idempotency-Key` header. */
export const IdempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_.:-]{8,128}$/, 'must be 8-128 letters, digits or _ . : -');

export const CheckoutRequestSchema = z
  .object({
    /** One of the caller's saved addresses. */
    addressId: z.uuid(),
    /**
     * The total the customer agreed to, in minor units. When given and the live
     * total differs (a price changed), checkout fails with CONFLICT instead of
     * charging a different amount.
     */
    expectedTotalMinor: z.number().int().min(0).optional(),
  })
  .meta({ id: 'CheckoutRequest' });
export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>;

// ─── Admin ──────────────────────────────────────────────────────────────────

export const AdminOrderSchema = OrderSchema.extend({
  customer: z.object({ id: z.uuid(), email: z.string(), name: z.string() }),
  events: z.array(
    OrderEventSchema.extend({
      actor: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    }),
  ),
}).meta({ id: 'AdminOrder' });
export type AdminOrder = z.infer<typeof AdminOrderSchema>;

export const AdminOrderSummarySchema = OrderSummarySchema.extend({
  customer: z.object({ id: z.uuid(), email: z.string(), name: z.string() }),
}).meta({ id: 'AdminOrderSummary' });
export type AdminOrderSummary = z.infer<typeof AdminOrderSummarySchema>;

export const AdminOrderListQuerySchema = OrderListQuerySchema.extend({
  /** Order number or customer email (case-insensitive, partial). */
  q: z.string().trim().min(1).max(200).optional(),
});
export type AdminOrderListQuery = z.infer<typeof AdminOrderListQuerySchema>;

export const AdminOrderListResponseSchema = paginatedResponseSchema(AdminOrderSummarySchema).meta({
  id: 'AdminOrderListResponse',
});
export type AdminOrderListResponse = z.infer<typeof AdminOrderListResponseSchema>;

/** Statuses an admin may set by hand. PAID and REFUNDED come from payments (Phase 6). */
export const AdminOrderStatusUpdateSchema = z
  .object({
    status: z.enum(['FULFILLED', 'CANCELLED']),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .meta({ id: 'AdminOrderStatusUpdate' });
export type AdminOrderStatusUpdate = z.infer<typeof AdminOrderStatusUpdateSchema>;

export const CancelOrderRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500).optional() })
  .meta({ id: 'CancelOrderRequest' });
export type CancelOrderRequest = z.infer<typeof CancelOrderRequestSchema>;
