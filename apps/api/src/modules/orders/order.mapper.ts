import type {
  Address,
  AdminOrder,
  AdminOrderSummary,
  Order,
  OrderSummary,
  ShippingAddress,
} from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { parseAttributes } from '../catalog/product.mapper.js';

/** Everything an order view needs, in one query. */
export const ORDER_INCLUDE = {
  items: { orderBy: { createdAt: 'asc' } },
  events: {
    orderBy: { createdAt: 'asc' },
    include: { actor: { select: { id: true, name: true } } },
  },
  user: { select: { id: true, email: true, name: true } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

type SummaryRow = Prisma.OrderGetPayload<{
  include: {
    items: { take: 1; select: { imageUrl: true } };
    user: { select: { id: true; email: true; name: true } };
  };
}>;

/**
 * Copies the parts of a saved address that an order keeps, so later edits to
 * the address book don't change past orders.
 *
 * @param address - The customer's saved address.
 * @returns The snapshot stored on the order.
 */
export function toShippingAddress(address: Address): ShippingAddress {
  return {
    recipientName: address.recipientName,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
}

/**
 * Maps an order row to the customer's view: items, totals, address and status
 * history (without who changed it).
 *
 * @param row - The order loaded with ORDER_INCLUDE.
 * @returns The order as returned to its customer.
 */
export function toOrder(row: OrderRow): Order {
  const money = (amount: number) => ({ amount, currency: row.currency });
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    itemCount: row.itemCount,
    total: money(row.totalMinor),
    placedAt: row.createdAt.toISOString(),
    items: row.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      productId: item.productId,
      productSlug: item.productSlug,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      attributes: parseAttributes(item.attributes),
      imageUrl: item.imageUrl,
      unitPrice: money(item.unitPriceMinor),
      quantity: item.quantity,
      lineTotal: money(item.lineTotalMinor),
    })),
    subtotal: money(row.subtotalMinor),
    shipping: money(row.shippingMinor),
    shippingAddress: row.shippingAddress as ShippingAddress,
    expiresAt: row.status === 'PENDING_PAYMENT' ? (row.expiresAt?.toISOString() ?? null) : null,
    paidAt: row.paidAt?.toISOString() ?? null,
    fulfilledAt: row.fulfilledAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    events: row.events.map((event) => ({
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      reason: event.reason,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

/**
 * Maps an order row to the admin view: the customer's view plus the customer
 * and who made each status change.
 *
 * @param row - The order loaded with ORDER_INCLUDE.
 * @returns The order as returned by the admin API.
 */
export function toAdminOrder(row: OrderRow): AdminOrder {
  return {
    ...toOrder(row),
    customer: row.user,
    events: row.events.map((event) => ({
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      reason: event.reason,
      createdAt: event.createdAt.toISOString(),
      actor: event.actor,
    })),
  };
}

/**
 * Maps an order row to a list entry for its customer.
 *
 * @param row - The order with its first item's image.
 * @returns The summary.
 */
export function toOrderSummary(row: SummaryRow): OrderSummary {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    itemCount: row.itemCount,
    total: { amount: row.totalMinor, currency: row.currency },
    placedAt: row.createdAt.toISOString(),
    imageUrl: row.items[0]?.imageUrl ?? null,
  };
}

/**
 * Maps an order row to an admin list entry, with the customer.
 *
 * @param row - The order with its first item's image and its customer.
 * @returns The admin summary.
 */
export function toAdminOrderSummary(row: SummaryRow): AdminOrderSummary {
  return { ...toOrderSummary(row), customer: row.user };
}
