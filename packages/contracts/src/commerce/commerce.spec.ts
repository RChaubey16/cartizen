import { describe, expect, it } from '@jest/globals';
import { AddCartItemRequestSchema, UpdateCartItemRequestSchema } from './cart.js';
import { CheckoutRequestSchema, IdempotencyKeySchema } from './order.js';

describe('cart schemas', () => {
  it('defaults the quantity to one', () => {
    expect(
      AddCartItemRequestSchema.parse({ variantId: '01936b2e-0000-7000-8000-000000000001' }),
    ).toEqual({ variantId: '01936b2e-0000-7000-8000-000000000001', quantity: 1 });
  });

  it('caps quantities per line', () => {
    expect(UpdateCartItemRequestSchema.safeParse({ quantity: 11 }).success).toBe(false);
    expect(UpdateCartItemRequestSchema.safeParse({ quantity: 0 }).success).toBe(false);
  });

  it('ignores client-supplied prices', () => {
    expect(
      AddCartItemRequestSchema.parse({
        variantId: '01936b2e-0000-7000-8000-000000000001',
        quantity: 2,
        priceMinor: 1,
      }),
    ).not.toHaveProperty('priceMinor');
  });
});

describe('checkout schemas', () => {
  it('accepts UUID-style idempotency keys and rejects odd ones', () => {
    expect(IdempotencyKeySchema.safeParse('6f1c2e9a-1b2c-4d5e-8f90-123456789abc').success).toBe(
      true,
    );
    expect(IdempotencyKeySchema.safeParse('short').success).toBe(false);
    expect(IdempotencyKeySchema.safeParse('has spaces in it').success).toBe(false);
  });

  it('never takes a total to charge, only one to check against', () => {
    const parsed = CheckoutRequestSchema.parse({
      addressId: '01936b2e-0000-7000-8000-000000000001',
      expectedTotalMinor: 4999,
      totalMinor: 1,
    });
    expect(parsed).toEqual({
      addressId: '01936b2e-0000-7000-8000-000000000001',
      expectedTotalMinor: 4999,
    });
  });
});
