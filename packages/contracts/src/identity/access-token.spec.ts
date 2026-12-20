import { describe, expect, it } from '@jest/globals';
import { GetOrderStatusInputSchema } from '../mcp/agent-tools.js';
import { CreateAccessTokenRequestSchema } from './access-token.js';

describe('CreateAccessTokenRequestSchema', () => {
  it('defaults to 90 days and removes duplicate scopes', () => {
    expect(
      CreateAccessTokenRequestSchema.parse({
        name: ' Claude ',
        scopes: ['cart:write', 'cart:write'],
      }),
    ).toEqual({ name: 'Claude', scopes: ['cart:write'], expiresInDays: 90 });
  });

  it.each([
    { name: 'x', scopes: [] },
    { name: 'x', scopes: ['orders:write'] },
    { name: '', scopes: ['cart:write'] },
    { name: 'x', scopes: ['cart:write'], expiresInDays: 366 },
  ])('rejects %o', (input) => {
    expect(CreateAccessTokenRequestSchema.safeParse(input).success).toBe(false);
  });
});

describe('GetOrderStatusInputSchema', () => {
  const checkoutId = '019b3a4e-7c1d-7f00-8000-0123456789ab';
  it('needs exactly one reference', () => {
    expect(GetOrderStatusInputSchema.safeParse({ checkoutId }).success).toBe(true);
    expect(GetOrderStatusInputSchema.safeParse({}).success).toBe(false);
    expect(
      GetOrderStatusInputSchema.safeParse({ checkoutId, orderNumber: 'CZ-20261219-7KQ4M2' })
        .success,
    ).toBe(false);
  });
});
