import { describe, expect, it } from '@jest/globals';
import { LOW_STOCK_THRESHOLD, toAvailability } from './availability.js';

describe('toAvailability', () => {
  it.each([
    [0, { availability: 'OUT_OF_STOCK', quantityRemaining: null }],
    [null, { availability: 'OUT_OF_STOCK', quantityRemaining: null }],
    [undefined, { availability: 'OUT_OF_STOCK', quantityRemaining: null }],
    [1, { availability: 'LOW_STOCK', quantityRemaining: 1 }],
    [LOW_STOCK_THRESHOLD, { availability: 'LOW_STOCK', quantityRemaining: LOW_STOCK_THRESHOLD }],
    [LOW_STOCK_THRESHOLD + 1, { availability: 'IN_STOCK', quantityRemaining: null }],
    [500, { availability: 'IN_STOCK', quantityRemaining: null }],
  ])('maps %p units', (quantity, expected) => {
    expect(toAvailability(quantity)).toEqual(expected);
  });
});
