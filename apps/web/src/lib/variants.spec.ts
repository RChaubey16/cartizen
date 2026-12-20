import type { ProductVariant } from '@cartizen/contracts';
import { describe, expect, it } from '@jest/globals';
import { choose, initialSelection, selectedVariant, sortOptions, valueState } from './variants';

function variant(color: string, size: string, stock: number): ProductVariant {
  return {
    id: `${color}-${size}`,
    sku: `${color}-${size}`,
    name: `${color} / ${size}`,
    attributes: { color, size },
    price: { amount: 100, currency: 'INR' },
    availability: stock === 0 ? 'OUT_OF_STOCK' : stock <= 5 ? 'LOW_STOCK' : 'IN_STOCK',
    quantityRemaining: stock > 5 ? null : stock,
  };
}

const variants = [
  variant('White', 'UK 9', 0),
  variant('White', 'UK 10', 20),
  variant('Black', 'UK 8', 3),
  variant('Black', 'UK 9', 20),
  variant('Red', 'UK 9', 0),
];
const options = sortOptions([
  { name: 'size', values: ['UK 9', 'UK 10', 'UK 8'] },
  { name: 'color', values: ['White', 'Black', 'Red'] },
]);

describe('variant options', () => {
  it('shows color first and sizes by number, leaving named sizes alone', () => {
    expect(options.map((option) => option.name)).toEqual(['color', 'size']);
    expect(options[1]?.values).toEqual(['UK 8', 'UK 9', 'UK 10']);
    expect(sortOptions([{ name: 'size', values: ['S', 'M', 'L'] }])[0]?.values).toEqual([
      'S',
      'M',
      'L',
    ]);
  });

  it('marks values as low, sold out or not made for the chosen color', () => {
    const state = (color: string, size: string) =>
      valueState(variants, options, { color }, 'size', size);
    expect(state('Black', 'UK 8')).toEqual({ kind: 'low', left: 3 });
    expect(state('White', 'UK 9')).toEqual({ kind: 'sold-out' });
    expect(state('White', 'UK 8')).toEqual({ kind: 'not-made' });
    expect(state('White', 'UK 10')).toEqual({ kind: 'available' });
  });

  it('never blocks a color because of the chosen size', () => {
    const selection = { color: 'Black', size: 'UK 8' };
    expect(valueState(variants, options, selection, 'color', 'White').kind).toBe('available');
    expect(valueState(variants, options, selection, 'color', 'Red').kind).toBe('sold-out');
  });

  it('keeps the size when the new color has it, and clears it otherwise', () => {
    expect(choose(variants, options, { color: 'Black', size: 'UK 9' }, 'color', 'White')).toEqual({
      color: 'White',
      size: 'UK 9',
    });
    expect(choose(variants, options, { color: 'Black', size: 'UK 8' }, 'color', 'White')).toEqual({
      color: 'White',
    });
  });

  it('opens with a color but leaves the size to the customer', () => {
    expect(initialSelection(variants, options)).toEqual({ color: 'White' });
    expect(initialSelection(variants, options, 'Black-UK 8')).toEqual({
      color: 'Black',
      size: 'UK 8',
    });
  });

  it('finds the variant only once every option is chosen', () => {
    expect(selectedVariant(variants, options, { color: 'Black' })).toBeUndefined();
    expect(selectedVariant(variants, options, { color: 'Black', size: 'UK 9' })?.id).toBe(
      'Black-UK 9',
    );
    expect(selectedVariant(variants.slice(0, 1), [], {})?.id).toBe('White-UK 9');
  });
});
