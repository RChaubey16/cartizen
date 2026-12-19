import { describe, expect, it } from '@jest/globals';
import { OrderStatusSchema, type OrderStatus } from '@cartizen/contracts';
import { decideTransition, isTerminal, type OrderActor } from './order-state.js';

const STATUSES = OrderStatusSchema.options;
const ACTORS: OrderActor[] = ['customer', 'admin', 'system'];

/** The complete table of allowed changes: from → to → actors, and whether stock is released. */
const EXPECTED: Record<string, { actors: OrderActor[]; releasesStock: boolean }> = {
  'PENDING_PAYMENT→PAID': { actors: ['system'], releasesStock: false },
  'PENDING_PAYMENT→CANCELLED': { actors: ['customer', 'admin'], releasesStock: true },
  'PENDING_PAYMENT→EXPIRED': { actors: ['system'], releasesStock: true },
  'PAID→FULFILLED': { actors: ['admin'], releasesStock: false },
  'PAID→REFUNDED': { actors: ['admin', 'system'], releasesStock: false },
  'FULFILLED→REFUNDED': { actors: ['admin', 'system'], releasesStock: false },
};

describe('decideTransition', () => {
  // Every (from, to, actor) combination: 6 × 6 × 3 = 108 cases.
  const cases = STATUSES.flatMap((from) =>
    STATUSES.flatMap((to) => ACTORS.map((actor) => [from, to, actor] as const)),
  );

  it.each(cases)('%s → %s by %s', (from: OrderStatus, to: OrderStatus, actor: OrderActor) => {
    const expected = EXPECTED[`${from}→${to}`];
    const decision = decideTransition(from, to, actor);
    if (expected?.actors.includes(actor)) {
      expect(decision).toEqual({ allowed: true, releasesStock: expected.releasesStock });
    } else {
      expect(decision.allowed).toBe(false);
    }
  });

  it('explains why a change is refused', () => {
    expect(decideTransition('PAID', 'CANCELLED', 'admin')).toEqual({
      allowed: false,
      reason: 'An order cannot go from PAID to CANCELLED',
    });
    expect(decideTransition('PENDING_PAYMENT', 'PAID', 'customer')).toEqual({
      allowed: false,
      reason: 'Only the system can mark an order PAID',
    });
  });

  it('never lets a customer or admin mark an order paid', () => {
    expect(decideTransition('PENDING_PAYMENT', 'PAID', 'admin').allowed).toBe(false);
    expect(decideTransition('PENDING_PAYMENT', 'PAID', 'customer').allowed).toBe(false);
  });
});

describe('isTerminal', () => {
  it.each(STATUSES)('%s', (status) => {
    expect(isTerminal(status)).toBe(['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(status));
  });
});
