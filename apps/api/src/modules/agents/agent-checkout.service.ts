import { Injectable } from '@nestjs/common';
import {
  type AgentCheckout,
  type AgentCheckoutItem,
  type AgentCheckoutListQuery,
  AgentCheckoutItemSchema,
  type AgentCheckoutStatus,
  type GetOrderStatusInput,
  type Order,
} from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { AuditService } from '../audit/audit.service.js';
import { CartService } from '../cart/cart.service.js';
import { type AgentContext, assertScope, toActor } from '../identity/agent-context.js';
import { CheckoutService } from '../orders/checkout.service.js';
import { OrderService } from '../orders/order.service.js';

/** How long the user has to answer. Nothing is reserved meanwhile. */
const CONFIRM_WINDOW_MS = 60 * 60_000;
const IDEMPOTENCY_SCOPE = 'agent-checkout';

const INCLUDE = { accessToken: { select: { id: true, name: true } } } as const;
type CheckoutRow = Prisma.AgentCheckoutGetPayload<{ include: typeof INCLUDE }>;

/**
 * Agent-prepared checkouts and their confirmation by the user.
 *
 * An agent can only prepare a checkout: a snapshot of the cart with its total. An order
 * comes into being when the signed-in user confirms it, and only if the cart and total are
 * still exactly what the user was shown. The delivery address is chosen by the user;
 * agents never see addresses.
 */
@Injectable()
export class AgentCheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly carts: CartService,
    private readonly checkouts: CheckoutService,
    private readonly orders: OrderService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Prepares a checkout of the user's current cart, replacing an earlier one that is still
   * waiting. Throws FORBIDDEN without the `checkout:initiate` scope and CONFLICT when the
   * cart is empty or has items that can't be bought.
   *
   * @param agent - The agent.
   * @returns The checkout, waiting for the user.
   */
  async begin(agent: AgentContext): Promise<AgentCheckout> {
    assertScope(agent, 'checkout:initiate');
    const { userId, tokenId } = agent;
    const cart = await this.carts.getCart({ userId });
    if (cart.items.length === 0) throw AppException.conflict('The cart is empty');
    if (!cart.checkoutReady || !cart.subtotal) {
      throw AppException.conflict(
        'Some items in the cart cannot be bought right now',
        cart.items
          .filter((item) => item.issue)
          .map((item) => ({ path: `items.${item.id}`, message: `${item.sku}: ${item.issue}` })),
      );
    }
    const { amount, currency } = cart.subtotal;
    const items = cart.items.map((item): AgentCheckoutItem => ({
      variantId: item.variantId,
      productSlug: item.productSlug,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      attributes: item.attributes,
      imageUrl: item.image?.url ?? null,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    }));

    const row = await this.prisma.$transaction(async (tx) => {
      // Serializes with other checkouts and confirmations of this user's cart.
      if (!(await this.carts.lockForCheckout(tx, userId))) {
        throw AppException.conflict('The cart is empty');
      }
      await tx.agentCheckout.updateMany({
        where: { userId, status: 'PENDING' },
        data: { status: 'SUPERSEDED' },
      });
      const created = await tx.agentCheckout.create({
        data: {
          userId,
          accessTokenId: tokenId,
          items,
          itemCount: cart.itemCount,
          totalMinor: amount,
          currency,
          expiresAt: new Date(Date.now() + CONFIRM_WINDOW_MS),
        },
        include: INCLUDE,
      });
      await this.audit.record(tx, toActor(agent), {
        action: 'agent_checkout.begin',
        entityType: 'agent_checkout',
        entityId: created.id,
        metadata: { totalMinor: amount, currency, itemCount: cart.itemCount },
      });
      return created;
    });
    return toAgentCheckout(row);
  }

  /**
   * Tells an agent how an order or a prepared checkout is doing. Throws FORBIDDEN without
   * the `orders:read` scope and NOT_FOUND for anything that isn't the user's.
   *
   * @param agent - The agent.
   * @param ref - An order number or a checkout id.
   * @returns The checkout's status (if asked by checkout) and the order, once there is one.
   */
  async getStatus(
    agent: AgentContext,
    { orderNumber, checkoutId }: GetOrderStatusInput,
  ): Promise<{ checkoutStatus: AgentCheckoutStatus | null; order: Order | null }> {
    assertScope(agent, 'orders:read');
    if (orderNumber !== undefined) {
      const order = await this.orders.getByNumberForCustomer(agent.userId, orderNumber);
      return { checkoutStatus: null, order };
    }
    const checkout = await this.get(agent.userId, checkoutId ?? '');
    return {
      checkoutStatus: checkout.status,
      order: checkout.orderId
        ? await this.orders.getForCustomer(agent.userId, checkout.orderId)
        : null,
    };
  }

  /**
   * Lists the user's latest agent checkouts, newest first.
   *
   * @param userId - The user.
   * @param query - Optionally, the order whose checkout to find.
   * @returns At most 20 checkouts.
   */
  async list(userId: string, { orderId }: AgentCheckoutListQuery = {}): Promise<AgentCheckout[]> {
    const rows = await this.prisma.agentCheckout.findMany({
      where: { userId, ...(orderId ? { orderId } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
      include: INCLUDE,
    });
    return rows.map(toAgentCheckout);
  }

  /**
   * Fetches one of the user's agent checkouts. Throws NOT_FOUND for unknown ids and other
   * users' checkouts alike.
   *
   * @param userId - The user.
   * @param checkoutId - The checkout id.
   * @returns The checkout.
   */
  async get(userId: string, checkoutId: string): Promise<AgentCheckout> {
    const row = await this.prisma.agentCheckout.findFirst({
      where: { id: checkoutId, userId },
      include: INCLUDE,
    });
    if (!row) throw AppException.notFound('Checkout not found');
    return toAgentCheckout(row);
  }

  /**
   * Places the order the user was shown. Only call this for a signed-in user, never for an
   * agent. Confirming again returns the same order. Throws NOT_FOUND for an unknown
   * checkout or address, and CONFLICT when the checkout is no longer waiting, or when the
   * cart, prices or stock changed since the agent prepared it.
   *
   * @param actor - The signed-in user.
   * @param checkoutId - The checkout to confirm.
   * @param addressId - The delivery address the user chose.
   * @returns The order, waiting for payment.
   */
  async confirm(actor: Actor, checkoutId: string, addressId: string): Promise<Order> {
    const { userId } = actor;
    const checkout = await this.get(userId, checkoutId);
    if (checkout.orderId) return this.orders.getForCustomer(userId, checkout.orderId);
    if (checkout.status !== 'PENDING') throw notWaiting(checkout.status);

    const { order } = await this.checkouts.checkout(
      userId,
      checkoutId,
      { addressId, expectedTotalMinor: checkout.total.amount },
      {
        scope: IDEMPOTENCY_SCOPE,
        expectedLines: checkout.items,
        // Commits together with the order, so a checkout rejected or replaced meanwhile
        // rolls the order back.
        onPlaced: async (tx, placed) => {
          const { count } = await tx.agentCheckout.updateMany({
            where: { id: checkoutId, status: 'PENDING', expiresAt: { gt: new Date() } },
            data: { status: 'CONFIRMED', orderId: placed.id },
          });
          if (count === 0) throw AppException.conflict('This checkout is no longer waiting');
          await this.audit.record(tx, actor, {
            action: 'agent_checkout.confirm',
            entityType: 'agent_checkout',
            entityId: checkoutId,
            metadata: { orderId: placed.id, agentTokenId: checkout.agent.tokenId },
          });
        },
      },
    );
    return order;
  }

  /**
   * Turns a checkout down. The cart is left as it is. Rejecting again does nothing. Throws
   * NOT_FOUND for an unknown checkout and CONFLICT when it is no longer waiting.
   *
   * @param actor - The signed-in user.
   * @param checkoutId - The checkout to reject.
   * @returns The rejected checkout.
   */
  async reject(actor: Actor, checkoutId: string): Promise<AgentCheckout> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.agentCheckout.updateMany({
        where: {
          id: checkoutId,
          userId: actor.userId,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
        },
        data: { status: 'REJECTED' },
      });
      if (count === 0) return;
      await this.audit.record(tx, actor, {
        action: 'agent_checkout.reject',
        entityType: 'agent_checkout',
        entityId: checkoutId,
      });
    });
    const checkout = await this.get(actor.userId, checkoutId);
    if (checkout.status !== 'REJECTED') throw notWaiting(checkout.status);
    return checkout;
  }
}

/**
 * Builds the error for answering a checkout that is already settled.
 *
 * @param status - Its status.
 * @returns The CONFLICT exception to throw.
 */
function notWaiting(status: AgentCheckoutStatus): AppException {
  return AppException.conflict(`This checkout is ${status} and can no longer be answered`);
}

/**
 * Maps a checkout row to its public shape. A checkout that wasn't answered in time is
 * shown as EXPIRED.
 *
 * @param row - The checkout with its access token.
 * @returns The checkout as returned by the API.
 */
function toAgentCheckout(row: CheckoutRow): AgentCheckout {
  const lapsed = row.status === 'PENDING' && row.expiresAt.getTime() <= Date.now();
  return {
    id: row.id,
    status: lapsed ? 'EXPIRED' : row.status,
    agent: { tokenId: row.accessToken.id, name: row.accessToken.name },
    items: z.array(AgentCheckoutItemSchema).parse(row.items),
    itemCount: row.itemCount,
    total: { amount: row.totalMinor, currency: row.currency },
    expiresAt: row.expiresAt.toISOString(),
    orderId: row.orderId,
    createdAt: row.createdAt.toISOString(),
  };
}
