import type { AuditLogEntry } from '@cartizen/contracts';
import { price } from './format';

const TITLES: Record<string, string> = {
  'access_token.create': 'Access token created',
  'access_token.revoke': 'Access token revoked',
  'agent_checkout.begin': 'Agent checkout prepared',
  'agent_checkout.confirm': 'Agent checkout confirmed',
  'agent_checkout.reject': 'Agent checkout rejected',
  'cart.add_item': 'Cart item added',
  'cart.create': 'Cart created',
  'cart.remove_item': 'Cart item removed',
  'cart.update_item': 'Cart item changed',
  'category.create': 'Category created',
  'category.delete': 'Category deleted',
  'category.update': 'Category changed',
  'image.create': 'Image added',
  'image.delete': 'Image removed',
  'image.update': 'Image changed',
  'inventory.adjust': 'Stock adjusted',
  'product.create': 'Product created',
  'product.update': 'Product changed',
  'variant.create': 'Variant added',
  'variant.update': 'Variant changed',
};
const PRODUCT_STATUS: Record<string, string> = {
  ACTIVE: 'Product published',
  DRAFT: 'Product moved to draft',
  ARCHIVED: 'Product archived',
};
const ORDER_STATUS: Record<string, string> = {
  FULFILLED: 'Order marked fulfilled',
  CANCELLED: 'Order cancelled',
};

/** The kinds of things the audit log covers, with their names. */
export const AUDIT_TYPES = {
  product: 'Products',
  variant: 'Variants and stock',
  image: 'Images',
  category: 'Categories',
  order: 'Orders',
  cart: 'Carts',
  agent_checkout: 'Agent checkouts',
  access_token: 'Access tokens',
} as const;

/**
 * Makes a constant readable.
 *
 * @param value - E.g. "ORDER_PLACED" or "cart.add_item".
 * @returns E.g. "Order placed" or "Cart add item".
 */
export function words(value: string): string {
  const text = value.toLowerCase().replace(/[._]/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Says what an audit entry is about.
 *
 * @param entry - The entry.
 * @returns E.g. "Product published".
 */
export function auditTitle({ action, metadata }: AuditLogEntry): string {
  const to = String(metadata['to']);
  if (action === 'product.status_change') return PRODUCT_STATUS[to] ?? words(action);
  if (action === 'order.status_change') return ORDER_STATUS[to] ?? words(action);
  return TITLES[action] ?? words(action);
}

/**
 * Sums up what changed.
 *
 * @param entry - The entry.
 * @returns E.g. "+20 · Restock · 3 → 23"; empty when the title says it all.
 */
export function auditSummary({ action, metadata: data }: AuditLogEntry): string {
  if (action === 'inventory.adjust') {
    const delta = Number(data['delta']);
    const after = Number(data['quantityAfter']);
    return `${signed(delta)} · ${words(String(data['reason']))} · ${after - delta} → ${after}`;
  }
  if (action.endsWith('status_change')) {
    const reason = data['reason'] ? ` · “${String(data['reason'])}”` : '';
    return `${words(String(data['from']))} → ${words(String(data['to']))}${reason}`;
  }
  if (typeof data['totalMinor'] === 'number') {
    return price({ amount: data['totalMinor'], currency: String(data['currency']) });
  }
  return Array.isArray(data['fields']) ? data['fields'].map(String).map(words).join(', ') : '';
}

/**
 * Writes a change with its sign.
 *
 * @param value - The change.
 * @returns E.g. "+20" or "−1".
 */
export function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}
