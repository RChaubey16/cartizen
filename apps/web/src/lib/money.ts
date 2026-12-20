/**
 * Reads an amount in rupees, as typed, into minor units. Works on the digits, because
 * multiplying a decimal by 100 can be off by one.
 *
 * @param text - E.g. "7,499" or "7499.50".
 * @returns The amount in paise, or null when it isn't an amount.
 */
export function toMinor(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.replace(/[\s,₹]/g, ''));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/**
 * Writes minor units as rupees for a text field.
 *
 * @param minor - The amount in paise.
 * @returns E.g. "7499.00".
 */
export function fromMinor(minor: number): string {
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}
