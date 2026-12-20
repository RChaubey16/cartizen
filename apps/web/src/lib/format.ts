import type { Money, PriceRange } from '@cartizen/contracts';
import { formatMoney } from '@cartizen/shared';

// The shop's time zone, so the server and the browser render the same text.
const TIME_ZONE = 'Asia/Kolkata';
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const TIME = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});

/**
 * Formats a price.
 *
 * @param money - The amount in minor units, with its currency.
 * @returns E.g. "₹1,24,999.00".
 */
export function price(money: Money): string {
  return formatMoney(money.amount, money.currency);
}

/**
 * Formats a product's price range.
 *
 * @param range - The lowest and highest variant price.
 * @returns One price, or "From ₹…" when variants differ.
 */
export function priceRange({ min, max }: PriceRange): string {
  return min.amount === max.amount ? price(min) : `From ${price(min)}`;
}

/**
 * Formats a date.
 *
 * @param iso - An ISO timestamp.
 * @returns E.g. "19 Dec 2026".
 */
export function date(iso: string): string {
  return DATE.format(new Date(iso)).replace('Sept', 'Sep');
}

/**
 * Formats a time of day.
 *
 * @param iso - An ISO timestamp.
 * @returns E.g. "11:42".
 */
export function time(iso: string): string {
  return TIME.format(new Date(iso));
}

/**
 * Adds the right noun form to a count.
 *
 * @param count - How many.
 * @param singular - The noun for one.
 * @param plural - The noun for any other count; adds "s" by default.
 * @returns E.g. "1 item" or "1,240 items".
 */
export function count(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString('en-IN')} ${count === 1 ? singular : plural}`;
}

/**
 * Lists a variant's option values, color first.
 *
 * @param attributes - The options, e.g. { size: "UK 9", color: "Chalk" }.
 * @returns E.g. "Chalk · UK 9".
 */
export function optionText(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .sort(([a], [b]) => Number(/^colou?r$/i.test(b)) - Number(/^colou?r$/i.test(a)))
    .map(([, value]) => value)
    .join(' · ');
}

/**
 * Formats a moment.
 *
 * @param iso - An ISO timestamp.
 * @returns E.g. "20 Dec 2026, 10:42".
 */
export function dateTime(iso: string): string {
  return `${date(iso)}, ${time(iso)}`;
}

/**
 * Formats a moment that is often recent.
 *
 * @param iso - An ISO timestamp.
 * @returns E.g. "Today, 10:42", or just the date when it was another day.
 */
export function recent(iso: string): string {
  return date(iso) === date(new Date().toISOString()) ? `Today, ${time(iso)}` : date(iso);
}
