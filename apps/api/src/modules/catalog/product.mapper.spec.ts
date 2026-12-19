import { describe, expect, it } from '@jest/globals';
import { deriveOptions, parseAttributes, toPriceRange } from './product.mapper.js';

describe('parseAttributes', () => {
  it('accepts string maps', () => {
    expect(parseAttributes({ color: 'Black', size: 'M' })).toEqual({ color: 'Black', size: 'M' });
  });

  it.each([null, 'Black', ['Black'], { size: 9 }])('treats %p as no attributes', (value) => {
    expect(parseAttributes(value)).toEqual({});
  });
});

describe('deriveOptions', () => {
  it('collects unique values per attribute in first-seen order', () => {
    expect(
      deriveOptions([
        { attributes: { color: 'Black', size: 'M' } },
        { attributes: { color: 'Black', size: 'L' } },
        { attributes: { color: 'Navy', size: 'M' } },
      ]),
    ).toEqual([
      { name: 'color', values: ['Black', 'Navy'] },
      { name: 'size', values: ['M', 'L'] },
    ]);
  });

  it('returns no options for attribute-less variants', () => {
    expect(deriveOptions([{ attributes: {} }])).toEqual([]);
  });
});

describe('toPriceRange', () => {
  it('finds min and max prices', () => {
    expect(
      toPriceRange([
        { priceMinor: 149900, currency: 'INR' },
        { priceMinor: 99900, currency: 'INR' },
        { priceMinor: 199900, currency: 'INR' },
      ]),
    ).toEqual({
      min: { amount: 99900, currency: 'INR' },
      max: { amount: 199900, currency: 'INR' },
    });
  });

  it('throws without variants', () => {
    expect(() => toPriceRange([])).toThrow();
  });
});
