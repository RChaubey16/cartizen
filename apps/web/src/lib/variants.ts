import type { ProductOption, ProductVariant } from '@cartizen/contracts';

/** Chosen option values, e.g. { color: "Black" }. */
export type Selection = Record<string, string>;

export type ValueState =
  | { kind: 'available' }
  | { kind: 'low'; left: number }
  | { kind: 'sold-out' }
  | { kind: 'not-made' };

/** The most one order may contain of a variant. */
export const MAX_QUANTITY = 10;

/**
 * Tells whether an option is a color, however it is spelled.
 *
 * @param name - The option's name.
 * @returns True for color options.
 */
export function isColor(name: string): boolean {
  return /^colou?r$/i.test(name);
}

/**
 * Puts options in display order: color first, and numbered values such as "UK 9" by number.
 *
 * @param options - The product's options.
 * @returns Sorted copies.
 */
export function sortOptions(options: ProductOption[]): ProductOption[] {
  return options
    .map(({ name, values }) => ({
      name,
      values: values.every((value) => /\d/.test(value))
        ? values.toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        : values,
    }))
    .sort((a, b) => Number(isColor(b.name)) - Number(isColor(a.name)));
}

/**
 * Finds the variants that have all the given values.
 *
 * @param variants - The product's variants.
 * @param selection - The values to look for.
 * @returns The matching variants.
 */
export function matching(variants: ProductVariant[], selection: Selection): ProductVariant[] {
  return variants.filter((variant) =>
    Object.entries(selection).every(([name, value]) => variant.attributes[name] === value),
  );
}

/**
 * Finds the one variant that a selection stands for.
 *
 * @param variants - The product's variants.
 * @param options - The product's options.
 * @param selection - The chosen values.
 * @returns The variant, or undefined while an option is still open.
 */
export function selectedVariant(
  variants: ProductVariant[],
  options: ProductOption[],
  selection: Selection,
): ProductVariant | undefined {
  if (options.some((option) => selection[option.name] === undefined)) return undefined;
  return matching(variants, selection)[0];
}

/**
 * Tells what choosing a value would lead to, given the options before it. Later options
 * don't count: they are cleared when they don't fit the new choice.
 *
 * @param variants - The product's variants.
 * @param options - The options in display order.
 * @param selection - The values chosen so far.
 * @param name - The option the value belongs to.
 * @param value - The value.
 * @returns Whether it can be bought, is sold out, or doesn't exist.
 */
export function valueState(
  variants: ProductVariant[],
  options: ProductOption[],
  selection: Selection,
  name: string,
  value: string,
): ValueState {
  const candidates = matching(variants, {
    ...earlier(options, selection, name),
    [name]: value,
  });
  const [only] = candidates;
  if (!only) return { kind: 'not-made' };
  if (candidates.every((variant) => variant.availability === 'OUT_OF_STOCK')) {
    return { kind: 'sold-out' };
  }
  if (candidates.length === 1 && only.quantityRemaining !== null) {
    return { kind: 'low', left: only.quantityRemaining };
  }
  return { kind: 'available' };
}

/**
 * Chooses a value, and drops later choices that don't exist with it.
 *
 * @param variants - The product's variants.
 * @param options - The options in display order.
 * @param selection - The values chosen so far.
 * @param name - The option to change.
 * @param value - Its new value.
 * @returns The new selection.
 */
export function choose(
  variants: ProductVariant[],
  options: ProductOption[],
  selection: Selection,
  name: string,
  value: string,
): Selection {
  let next: Selection = { ...earlier(options, selection, name), [name]: value };
  const index = options.findIndex((option) => option.name === name);
  for (const option of options.slice(index + 1)) {
    const chosen = selection[option.name];
    if (chosen === undefined) continue;
    const candidate = { ...next, [option.name]: chosen };
    if (matching(variants, candidate).length > 0) next = candidate;
  }
  return next;
}

/**
 * Picks what is chosen when the page opens: the linked variant, or else the first color
 * that can be bought and every option with a single value. Sizes are left to the customer.
 *
 * @param variants - The product's variants.
 * @param options - The options in display order.
 * @param variantId - A variant to open with, e.g. from a cart link.
 * @returns The first selection.
 */
export function initialSelection(
  variants: ProductVariant[],
  options: ProductOption[],
  variantId?: string,
): Selection {
  const linked = variants.find((variant) => variant.id === variantId);
  if (linked) return { ...linked.attributes };
  let selection: Selection = {};
  for (const { name, values } of options) {
    const value =
      values.length === 1
        ? values[0]
        : isColor(name)
          ? (values.find((color) =>
              matching(variants, { [name]: color }).some(
                (variant) => variant.availability !== 'OUT_OF_STOCK',
              ),
            ) ?? values[0])
          : undefined;
    if (value !== undefined) selection = { ...selection, [name]: value };
  }
  return selection;
}

/**
 * Keeps only the choices made in options before the given one.
 *
 * @param options - The options in display order.
 * @param selection - The chosen values.
 * @param name - The option to stop at.
 * @returns The earlier choices.
 */
function earlier(options: ProductOption[], selection: Selection, name: string): Selection {
  const result: Selection = {};
  for (const option of options) {
    if (option.name === name) break;
    const value = selection[option.name];
    if (value !== undefined) result[option.name] = value;
  }
  return result;
}
