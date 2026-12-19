import type { Cart, CartItem, CartItemIssue } from '@cartizen/contracts';
import { toAvailability } from '../inventory/availability.js';
import type { VariantSnapshot } from '../catalog/product.service.js';

/** A stored cart line: just a variant and a quantity, never a price. */
export type CartLine = { id: string; variantId: string; quantity: number };

/**
 * Builds the cart as shown to the customer from its stored lines plus live
 * prices and stock. Lines that can't be bought (no longer for sale, or not
 * enough stock) are flagged with an issue and left out of the totals, so the
 * subtotal is always what checkout would charge right now.
 *
 * @param cartId - The cart's id, or null when there is no cart yet.
 * @param lines - The stored lines, in display order.
 * @param snapshots - Live variant details by variant id.
 * @param stock - Live available quantities by variant id.
 * @returns The cart with per-line prices, issues and server-computed totals.
 */
export function buildCartView(
  cartId: string | null,
  lines: readonly CartLine[],
  snapshots: ReadonlyMap<string, VariantSnapshot>,
  stock: ReadonlyMap<string, number>,
): Cart {
  const items: CartItem[] = [];
  let subtotalMinor = 0;
  let itemCount = 0;
  let currency: string | null = null;

  for (const line of lines) {
    const snapshot = snapshots.get(line.variantId);
    if (!snapshot) continue; // the variant no longer exists at all
    const available = stock.get(line.variantId) ?? 0;
    const issue = lineIssue(snapshot, line.quantity, available);
    const lineTotalMinor = snapshot.priceMinor * line.quantity;
    if (!issue) {
      subtotalMinor += lineTotalMinor;
      itemCount += line.quantity;
      currency ??= snapshot.currency;
    }
    items.push({
      id: line.id,
      variantId: snapshot.variantId,
      productId: snapshot.productId,
      productSlug: snapshot.productSlug,
      productName: snapshot.productName,
      variantName: snapshot.variantName,
      sku: snapshot.sku,
      attributes: snapshot.attributes,
      image: snapshot.image,
      unitPrice: { amount: snapshot.priceMinor, currency: snapshot.currency },
      quantity: line.quantity,
      lineTotal: { amount: lineTotalMinor, currency: snapshot.currency },
      ...(snapshot.purchasable
        ? toAvailability(available)
        : { availability: 'OUT_OF_STOCK' as const, quantityRemaining: null }),
      issue,
    });
  }

  return {
    id: cartId,
    items,
    itemCount,
    subtotal: currency ? { amount: subtotalMinor, currency } : null,
    checkoutReady: items.length > 0 && items.every((item) => item.issue === null),
  };
}

/**
 * Works out why a line can't be bought right now, if at all.
 *
 * @param snapshot - The variant's live details.
 * @param quantity - Units the line asks for.
 * @param available - Units in stock.
 * @returns The issue, or null when the line can be bought as is.
 */
function lineIssue(
  snapshot: VariantSnapshot,
  quantity: number,
  available: number,
): CartItemIssue | null {
  if (!snapshot.purchasable) return 'UNAVAILABLE';
  if (available < quantity) return 'INSUFFICIENT_STOCK';
  return null;
}
