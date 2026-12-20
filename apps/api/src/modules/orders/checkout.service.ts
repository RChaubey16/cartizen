import { Injectable } from '@nestjs/common';
import type { CheckoutRequest, ErrorDetail, Order } from '@cartizen/contracts';
import { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { AppConfig } from '../../config/app-config.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { type LockedCart, CartService } from '../cart/cart.service.js';
import type { VariantSnapshot } from '../catalog/product.service.js';
import { ProductService } from '../catalog/product.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { AddressService } from '../users/address.service.js';
import { generateOrderNumber } from './order-number.js';
import { ORDER_INCLUDE, toOrder, toShippingAddress } from './order.mapper.js';

export const CHECKOUT_SCOPE = 'checkout';

/** A checkout's result, and whether it was replayed from an earlier identical request. */
export type CheckoutResult = { order: Order; replayed: boolean };

/** Extra conditions for checkouts that don't come straight from the customer's cart page. */
export type CheckoutOptions = {
  /** Keeps these idempotency keys apart from the ones customers choose. */
  scope?: string;
  /** What the customer agreed to buy. Any other cart content fails with CONFLICT. */
  expectedLines?: readonly { variantId: string; quantity: number }[];
  /** Runs in the same transaction once the order is written; throwing undoes the order. */
  onPlaced?: (tx: Prisma.TransactionClient, order: Order) => Promise<void>;
};

/** Order placement does several statements per line; allow more than the 5 s default. */
const CHECKOUT_TIMEOUT_MS = 15_000;
/** A random order-number collision is ~1 in a billion per day; retrying once is plenty. */
const MAX_ATTEMPTS = 2;

/**
 * Turns the customer's cart into an order (architecture doc §11.2). Everything
 * happens in one transaction, so a failure anywhere leaves no order, no stock
 * change and the cart untouched:
 *
 * 1. lock the cart (serializes checkouts per customer)
 * 2. replay the stored result if this Idempotency-Key was already used
 * 3. re-read live prices and availability; reject anything not for sale
 * 4. compute totals on the server; reject if they differ from what the customer saw
 * 5. take the stock with conditional updates (never oversells)
 * 6. write the order with frozen item and address snapshots
 * 7. mark the cart converted and store the result under the key
 *
 * Payment is not taken here: the order waits in PENDING_PAYMENT and expires
 * (releasing its stock) if unpaid.
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly carts: CartService,
    private readonly products: ProductService,
    private readonly inventory: InventoryService,
    private readonly addresses: AddressService,
    private readonly idempotency: IdempotencyService,
    private readonly config: AppConfig,
  ) {}

  /**
   * Places an order from the customer's cart. A retry with the same key and
   * body returns the original order. Throws NOT_FOUND for an unknown address,
   * and CONFLICT when the cart is empty, an item is no longer for sale or short
   * on stock, the total changed from `expectedTotalMinor`, or the key was used
   * for a different request.
   *
   * @param userId - The customer.
   * @param idempotencyKey - The client's Idempotency-Key header.
   * @param input - The delivery address and, optionally, the total the customer agreed to.
   * @param options - Extra conditions, for agent-prepared checkouts.
   * @returns The order, and whether it was replayed.
   */
  async checkout(
    userId: string,
    idempotencyKey: string,
    input: CheckoutRequest,
    options: CheckoutOptions = {},
  ): Promise<CheckoutResult> {
    const ref = { userId, scope: options.scope ?? CHECKOUT_SCOPE, key: idempotencyKey };
    const requestHash = this.idempotency.hashRequest(input);

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const cart = await this.carts.lockForCheckout(tx, userId);
            const stored = await this.idempotency.find<Order>(tx, ref, requestHash);
            if (stored) return { order: stored.body, replayed: true };

            if (options.expectedLines && !hasSameLines(cart, options.expectedLines)) {
              throw AppException.conflict('The cart changed since this checkout was prepared');
            }
            const order = await this.placeOrder(tx, userId, cart, input);
            await options.onPlaced?.(tx, order);
            await this.idempotency.save(
              tx,
              ref,
              requestHash,
              { status: 201, body: order as unknown as Prisma.InputJsonValue },
              order.id,
            );
            return { order, replayed: false };
          },
          { timeout: CHECKOUT_TIMEOUT_MS },
        );
      } catch (error) {
        if (attempt < MAX_ATTEMPTS && isOrderNumberCollision(error)) continue;
        throw error;
      }
    }
  }

  /**
   * Validates the cart against live data and writes the order, its items, its
   * first status event and its stock movements.
   *
   * @param tx - The open checkout transaction.
   * @param userId - The customer.
   * @param cart - The locked cart, or null when there is none.
   * @param input - The checkout request.
   * @returns The new order as returned to the customer.
   */
  private async placeOrder(
    tx: Prisma.TransactionClient,
    userId: string,
    cart: LockedCart | null,
    input: CheckoutRequest,
  ): Promise<Order> {
    if (!cart || cart.lines.length === 0) {
      throw AppException.conflict('Your cart is empty');
    }
    const address = await this.addresses.get(userId, input.addressId, tx);
    const snapshots = await this.products.getVariantSnapshots(
      cart.lines.map((line) => line.variantId),
      tx,
    );
    const lines = cart.lines.map((line) => ({ ...line, snapshot: snapshots.get(line.variantId) }));

    const unavailable = lines.filter((line) => !line.snapshot?.purchasable);
    if (unavailable.length > 0) {
      throw AppException.conflict(
        'Some items in your cart are no longer available',
        unavailable.map((line) => ({
          path: `items.${line.id}`,
          message: `${line.snapshot?.sku ?? 'item'} is no longer available`,
        })),
      );
    }
    const priced = lines as ((typeof lines)[number] & { snapshot: VariantSnapshot })[];
    const currency = priced[0]!.snapshot.currency;
    if (priced.some((line) => line.snapshot.currency !== currency)) {
      throw AppException.conflict('Your cart mixes currencies');
    }

    const subtotalMinor = priced.reduce(
      (sum, line) => sum + line.snapshot.priceMinor * line.quantity,
      0,
    );
    const shippingMinor = 0; // Free shipping for now.
    const totalMinor = subtotalMinor + shippingMinor;
    if (input.expectedTotalMinor !== undefined && input.expectedTotalMinor !== totalMinor) {
      throw AppException.conflict('Prices changed since you last saw your cart', [
        { path: 'expectedTotalMinor', message: `the total is now ${totalMinor}` },
      ]);
    }

    const order = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        userId,
        status: 'PENDING_PAYMENT',
        currency,
        subtotalMinor,
        shippingMinor,
        totalMinor,
        itemCount: priced.reduce((sum, line) => sum + line.quantity, 0),
        shippingAddress: toShippingAddress(address),
        expiresAt: new Date(Date.now() + this.config.env.ORDER_PAYMENT_TTL_MINUTES * 60_000),
        items: {
          create: priced.map((line) => ({
            variantId: line.variantId,
            productId: line.snapshot.productId,
            productName: line.snapshot.productName,
            productSlug: line.snapshot.productSlug,
            variantName: line.snapshot.variantName,
            sku: line.snapshot.sku,
            attributes: line.snapshot.attributes,
            imageUrl: line.snapshot.image?.url ?? null,
            unitPriceMinor: line.snapshot.priceMinor,
            quantity: line.quantity,
            lineTotalMinor: line.snapshot.priceMinor * line.quantity,
          })),
        },
        events: { create: { toStatus: 'PENDING_PAYMENT', actorId: userId } },
      },
    });

    const reservation = await this.inventory.reserve(tx, order.id, priced, userId);
    if (!reservation.ok) {
      const line = priced.find((item) => item.variantId === reservation.variantId);
      const detail: ErrorDetail = {
        path: `items.${line?.id ?? reservation.variantId}`,
        message:
          reservation.available === 0
            ? `${line?.snapshot.sku} is out of stock`
            : `only ${reservation.available} of ${line?.snapshot.sku} left`,
      };
      throw AppException.conflict('Some items in your cart are no longer in stock', [detail]);
    }

    await this.carts.markConverted(tx, cart.id);
    const saved = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: ORDER_INCLUDE,
    });
    return toOrder(saved);
  }
}

/**
 * Compares a cart with what the customer agreed to, ignoring the order of the lines.
 *
 * @param cart - The locked cart, if there is one.
 * @param expected - The agreed variants and quantities, one line per variant.
 * @returns True when both hold exactly the same items.
 */
function hasSameLines(
  cart: LockedCart | null,
  expected: readonly { variantId: string; quantity: number }[],
): boolean {
  const quantities = new Map(cart?.lines.map((line) => [line.variantId, line.quantity]));
  return (
    quantities.size === expected.length &&
    expected.every((line) => quantities.get(line.variantId) === line.quantity)
  );
}

/**
 * Detects the (very rare) case of a random order number already being taken.
 *
 * @param error - The error raised by the checkout transaction.
 * @returns True for a unique violation on the order number.
 */
function isOrderNumberCollision(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    JSON.stringify(error.meta ?? {}).includes('order_number')
  );
}
