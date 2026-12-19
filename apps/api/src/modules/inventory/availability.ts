import type { Availability } from '@cartizen/contracts';

/** At or below this many units a variant is shown as low stock. */
export const LOW_STOCK_THRESHOLD = 5;

export type AvailabilityView = { availability: Availability; quantityRemaining: number | null };

/**
 * Maps a stock level to what customers and agents may see. Exact quantities are
 * shown only when stock is low, so competitors can't scrape full stock levels.
 * A variant with no inventory row has zero stock.
 *
 * @param quantity - Units available, or null/undefined when there is no inventory row.
 * @returns The availability label and, for low stock only, the units remaining.
 */
export function toAvailability(quantity: number | null | undefined): AvailabilityView {
  const units = quantity ?? 0;
  if (units <= 0) return { availability: 'OUT_OF_STOCK', quantityRemaining: null };
  if (units <= LOW_STOCK_THRESHOLD) return { availability: 'LOW_STOCK', quantityRemaining: units };
  return { availability: 'IN_STOCK', quantityRemaining: null };
}
