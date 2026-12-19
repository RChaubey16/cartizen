import { type PriceRange, type ProductOption, VariantAttributesSchema } from '@cartizen/contracts';

/**
 * Reads a variant's attributes from their stored JSON. Anything malformed is shown
 * as no attributes rather than failing the request.
 *
 * @param value - The raw JSON from the database.
 * @returns The attributes as name → value, e.g. { color: "Black" }.
 */
export function parseAttributes(value: unknown): Record<string, string> {
  const result = VariantAttributesSchema.safeParse(value);
  return result.success ? result.data : {};
}

/**
 * Derives selectable options from variant attributes, keeping first-seen order,
 * e.g. [{ name: "color", values: ["Black","Navy"] }, { name: "size", values: ["S","M"] }].
 *
 * @param variants - The product's variants with parsed attributes.
 * @returns One option per attribute name, with its distinct values.
 */
export function deriveOptions(
  variants: readonly { attributes: Record<string, string> }[],
): ProductOption[] {
  const options = new Map<string, string[]>();
  for (const variant of variants) {
    for (const [name, value] of Object.entries(variant.attributes)) {
      const values = options.get(name) ?? [];
      if (!values.includes(value)) values.push(value);
      options.set(name, values);
    }
  }
  return [...options].map(([name, values]) => ({ name, values }));
}

/**
 * Finds the lowest and highest variant price. Throws when given no variants;
 * callers guarantee at least one.
 *
 * @param variants - The variants to compare.
 * @returns The minimum and maximum price as money.
 */
export function toPriceRange(
  variants: readonly { priceMinor: number; currency: string }[],
): PriceRange {
  const [first, ...rest] = variants;
  if (!first) {
    throw new Error('toPriceRange requires at least one variant');
  }
  let min = first;
  let max = first;
  for (const variant of rest) {
    if (variant.priceMinor < min.priceMinor) min = variant;
    if (variant.priceMinor > max.priceMinor) max = variant;
  }
  return {
    min: { amount: min.priceMinor, currency: min.currency },
    max: { amount: max.priceMinor, currency: max.currency },
  };
}
