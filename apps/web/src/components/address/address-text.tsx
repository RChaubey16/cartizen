import type { ShippingAddress } from '@cartizen/contracts';

const REGIONS = new Intl.DisplayNames('en', { type: 'region' });

/**
 * Names a country.
 *
 * @param code - Its ISO code, e.g. "IN".
 * @returns E.g. "India"; the code itself when it is unknown.
 */
export function countryName(code: string): string {
  try {
    return REGIONS.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * A postal address as people write it.
 *
 * @param props - The address.
 * @returns The address lines with the phone number.
 */
export function AddressText({ address }: { address: ShippingAddress }) {
  return (
    <address className="flex flex-col text-[15px] leading-relaxed break-words not-italic">
      <span>{address.recipientName}</span>
      <span>{[address.line1, address.line2].filter(Boolean).join(', ')}</span>
      <span>
        {address.city}, {address.state} {address.postalCode}, {countryName(address.country)}
      </span>
      <span className="num text-sm text-muted-foreground">{address.phone}</span>
    </address>
  );
}
