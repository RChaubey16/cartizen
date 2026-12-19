import { type PriceRange, type ProductOption, VariantAttributesSchema } from '@cartizen/contracts';

/** Variant attributes are stored as JSON; anything malformed is shown as no attributes. */
export function parseAttributes(value: unknown): Record<string, string> {
  const result = VariantAttributesSchema.safeParse(value);
  return result.success ? result.data : {};
}

/**
 * Derives selectable options from variant attributes, keeping first-seen order,
 * e.g. [{ name: "color", values: ["Black","Navy"] }, { name: "size", values: ["S","M"] }].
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

/** Lowest and highest variant price. Callers guarantee at least one variant. */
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
