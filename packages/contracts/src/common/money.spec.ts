import { describe, expect, it } from '@jest/globals';
import { MoneySchema } from './money.js';

describe('MoneySchema', () => {
  it('accepts integer minor units with an ISO currency', () => {
    expect(MoneySchema.safeParse({ amount: 249900, currency: 'INR' }).success).toBe(true);
  });

  it('rejects fractional amounts', () => {
    expect(MoneySchema.safeParse({ amount: 24.99, currency: 'INR' }).success).toBe(false);
  });

  it('rejects malformed currency codes', () => {
    expect(MoneySchema.safeParse({ amount: 100, currency: 'inr' }).success).toBe(false);
  });
});
