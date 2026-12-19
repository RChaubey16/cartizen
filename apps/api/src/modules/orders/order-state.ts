import type { OrderStatus } from '@cartizen/contracts';

/** Who is asking to change an order's status. */
export type OrderActor = 'customer' | 'admin' | 'system';

type Transition = {
  /** Who may make this change. */
  actors: readonly OrderActor[];
  /** Whether the order's stock goes back on the shelf. */
  releasesStock: boolean;
};

/**
 * Every allowed status change. Anything not listed is forbidden.
 *
 * - Unpaid orders can be cancelled (customer or admin) or expire (system); both
 *   release their stock. Only the payment system marks an order PAID.
 * - Paid orders are fulfilled by an admin. Refunds (Phase 6) never restock
 *   automatically, because the goods may already have shipped.
 * - CANCELLED, EXPIRED and REFUNDED are final.
 */
export const ORDER_TRANSITIONS: Readonly<
  Record<OrderStatus, Partial<Record<OrderStatus, Transition>>>
> = {
  PENDING_PAYMENT: {
    PAID: { actors: ['system'], releasesStock: false },
    CANCELLED: { actors: ['customer', 'admin'], releasesStock: true },
    EXPIRED: { actors: ['system'], releasesStock: true },
  },
  PAID: {
    FULFILLED: { actors: ['admin'], releasesStock: false },
    REFUNDED: { actors: ['admin', 'system'], releasesStock: false },
  },
  FULFILLED: {
    REFUNDED: { actors: ['admin', 'system'], releasesStock: false },
  },
  CANCELLED: {},
  EXPIRED: {},
  REFUNDED: {},
};

export type TransitionDecision =
  { allowed: true; releasesStock: boolean } | { allowed: false; reason: string };

/**
 * Decides whether an actor may move an order from one status to another.
 *
 * @param from - The order's current status.
 * @param to - The requested status.
 * @param actor - Who is asking.
 * @returns Whether the change is allowed and, if so, whether stock must be released.
 */
export function decideTransition(
  from: OrderStatus,
  to: OrderStatus,
  actor: OrderActor,
): TransitionDecision {
  const transition = ORDER_TRANSITIONS[from][to];
  if (!transition) {
    return { allowed: false, reason: `An order cannot go from ${from} to ${to}` };
  }
  if (!transition.actors.includes(actor)) {
    return {
      allowed: false,
      reason: `Only the ${transition.actors.join(' or ')} can mark an order ${to}`,
    };
  }
  return { allowed: true, releasesStock: transition.releasesStock };
}

/**
 * Tells whether a status is final, so nothing can change it any more.
 *
 * @param status - The order status.
 * @returns True for CANCELLED, EXPIRED and REFUNDED.
 */
export function isTerminal(status: OrderStatus): boolean {
  return Object.keys(ORDER_TRANSITIONS[status]).length === 0;
}
