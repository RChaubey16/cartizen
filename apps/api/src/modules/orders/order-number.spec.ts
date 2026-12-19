import { describe, expect, it } from '@jest/globals';
import { generateOrderNumber } from './order-number.js';

describe('generateOrderNumber', () => {
  it('uses the UTC date and six unambiguous characters', () => {
    const number = generateOrderNumber(new Date('2026-12-19T23:30:00Z'));
    expect(number).toMatch(/^CZ-20261219-[0-9A-HJKMNP-TV-Z]{6}$/);
  });

  it('is random', () => {
    const numbers = new Set(Array.from({ length: 200 }, () => generateOrderNumber()));
    expect(numbers.size).toBe(200);
  });
});
