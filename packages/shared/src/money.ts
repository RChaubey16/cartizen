/**
 * Money helpers. Amounts are always integer minor units (e.g. paise for INR).
 * Never use floating-point arithmetic on money.
 */

/** Number of minor-unit digits for a currency (INR → 2, JPY → 0). */
export function minorUnitDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

export function assertMinorUnits(amount: number): void {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Money amount must be a safe integer in minor units, got ${amount}`);
  }
}

/** Formats minor units for display, e.g. formatMoney(249900, 'INR') → "₹2,499.00". */
export function formatMoney(amount: number, currency: string, locale = 'en-IN'): string {
  assertMinorUnits(amount);
  const digits = minorUnitDigits(currency);
  // Division happens only at the display edge; arithmetic stays in integers.
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    amount / 10 ** digits,
  );
}
