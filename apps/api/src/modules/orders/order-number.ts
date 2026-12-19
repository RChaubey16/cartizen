import { randomInt } from 'node:crypto';

/** Crockford base32: no I, L, O or U, so numbers are easy to read out and type. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Makes a customer-facing order number like "CZ-20261219-7KQ4M2": the UTC date
 * plus six random characters. Random rather than sequential, so it doesn't
 * reveal how many orders the shop takes. The database's unique index catches
 * the (1 in a billion per day) collision.
 *
 * @param now - The time the order is placed.
 * @returns The order number.
 */
export function generateOrderNumber(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `CZ-${date}-${suffix}`;
}
