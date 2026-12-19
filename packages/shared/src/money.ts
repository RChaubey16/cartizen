/**
 * Money helpers. Amounts are always integer minor units (e.g. paise for INR).
 * Never use floating-point arithmetic on money.
 */

/**
 * Looks up how many minor-unit digits a currency has (INR → 2, JPY → 0).
 *
 * @param currency - An ISO 4217 code.
 * @returns The number of decimal digits; 2 when Intl does not say.
 */
export function minorUnitDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/**
 * Guards money arithmetic: throws a RangeError unless the amount is a safe
 * integer, which catches floats and overflowed values early.
 *
 * @param amount - An amount in minor units.
 * @returns Nothing; returns normally when the amount is valid.
 */
export function assertMinorUnits(amount: number): void {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Money amount must be a safe integer in minor units, got ${amount}`);
  }
}

/**
 * Formats minor units for display, e.g. formatMoney(249900, 'INR') → "₹2,499.00".
 * Throws a RangeError for non-integer amounts.
 *
 * @param amount - The amount in minor units.
 * @param currency - An ISO 4217 code.
 * @param locale - The display locale; defaults to en-IN.
 * @returns The formatted price.
 */
export function formatMoney(amount: number, currency: string, locale = 'en-IN'): string {
  assertMinorUnits(amount);
  const digits = minorUnitDigits(currency);
  // Division happens only at the display edge; arithmetic stays in integers.
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    amount / 10 ** digits,
  );
}
