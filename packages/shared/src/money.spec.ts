import { describe, expect, it } from '@jest/globals';
import { assertMinorUnits, formatMoney, minorUnitDigits } from './money.js';

describe('minorUnitDigits', () => {
  it('knows currency precision', () => {
    expect(minorUnitDigits('INR')).toBe(2);
    expect(minorUnitDigits('JPY')).toBe(0);
  });
});

describe('formatMoney', () => {
  it('formats INR paise in Indian grouping', () => {
    expect(formatMoney(12345600, 'INR')).toBe('₹1,23,456.00');
  });

  it('formats zero-decimal currencies without scaling', () => {
    expect(formatMoney(500, 'JPY', 'en-US')).toBe('¥500');
  });

  it('rejects non-integer amounts', () => {
    expect(() => formatMoney(10.5, 'INR')).toThrow(RangeError);
  });
});

describe('assertMinorUnits', () => {
  it('rejects unsafe integers', () => {
    expect(() => assertMinorUnits(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
