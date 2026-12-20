import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type AddCartItemRequest,
  type Cart,
  MAX_CART_LINE_QUANTITY,
  MAX_CART_LINES,
} from '@cartizen/contracts';
import { Prisma } from '@cartizen/database';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { variantLabel } from '../audit/audit-label.js';
import { AuditService } from '../audit/audit.service.js';
import { ProductService } from '../catalog/product.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { ANONYMOUS_CART_TTL_DAYS } from './cart-cookie.js';
import { buildCartView, type CartLine } from './cart-view.js';

/**
 * Whose cart a request is about: a signed-in user, or an anonymous visitor
 * identified by the cart cookie (which may be missing or stale).
 */
export type CartOwner = { userId: string } | { anonymousToken: string | undefined };

/** A cart change, plus the token to put in the cookie when an anonymous cart was created or renewed. */
export type CartResult = { cart: Cart; anonymousToken?: string };

/** A locked cart's lines, for checkout. */
export type LockedCart = { id: string; lines: CartLine[] };

/** base64url of 32 bytes. Anything else is ignored without a database lookup. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Carts for signed-in users and anonymous visitors. Carts store only variants
 * and quantities; prices and stock are read live every time, so the totals
 * shown are always what checkout would charge. All writes to one cart are
 * serialized with a row lock.
 */
@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
    @InjectPinoLogger(CartService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Returns the caller's active cart with live prices, stock and totals. Callers
   * without a cart get an empty one (with a null id); nothing is created.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @returns The cart as shown to the customer.
   */
  async getCart(owner: CartOwner): Promise<Cart> {
    const cartId = await this.findActiveCartId(owner);
    return this.view(cartId);
  }

  /**
   * Adds units of a variant, on top of any already in the cart. Creates the cart
   * on first use (anonymous carts get a new token). Throws NOT_FOUND when the
   * variant is not for sale, and CONFLICT when the line would exceed the
   * per-line limit or the stock, when the cart is full, or when the variant's
   * currency differs from the rest of the cart.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @param input - The variant and how many units to add.
   * @param actor - Set when an agent makes the change, to audit it.
   * @returns The updated cart, and the anonymous token when the cookie must be (re)set.
   */
  async addItem(owner: CartOwner, input: AddCartItemRequest, actor?: Actor): Promise<CartResult> {
    const snapshot = (await this.products.getVariantSnapshots([input.variantId])).get(
      input.variantId,
    );
    if (!snapshot?.purchasable) {
      throw AppException.notFound('This product is not available');
    }
    const { cartId, anonymousToken } = await this.ensureCart(owner);

    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, cartId);
      const lines = await tx.cartItem.findMany({ where: { cartId } });
      const existing = lines.find((line) => line.variantId === input.variantId);
      if (!existing && lines.length >= MAX_CART_LINES) {
        throw AppException.conflict(`A cart can hold at most ${MAX_CART_LINES} different items`);
      }
      await this.assertSameCurrency(tx, lines, snapshot.currency);

      const quantity = (existing?.quantity ?? 0) + input.quantity;
      await this.assertQuantityAllowed(tx, input.variantId, quantity);
      if (existing) {
        await tx.cartItem.update({ where: { id: existing.id }, data: { quantity } });
      } else {
        await tx.cartItem.create({ data: { cartId, variantId: input.variantId, quantity } });
      }
      await this.touch(tx, cartId, owner);
      await this.auditChange(tx, actor, 'cart.add_item', cartId, {
        variantId: input.variantId,
        quantity,
      });
    });

    return { cart: await this.view(cartId), ...(anonymousToken ? { anonymousToken } : {}) };
  }

  /**
   * Sets a line's quantity. Throws NOT_FOUND when the line is not in the
   * caller's cart, and CONFLICT when the quantity exceeds the stock.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @param itemId - The cart line.
   * @param quantity - The new quantity.
   * @param actor - Set when an agent makes the change, to audit it.
   * @returns The updated cart.
   */
  async updateItem(
    owner: CartOwner,
    itemId: string,
    quantity: number,
    actor?: Actor,
  ): Promise<Cart> {
    const cartId = await this.requireActiveCartId(owner);
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, cartId);
      const line = await tx.cartItem.findFirst({ where: { id: itemId, cartId } });
      if (!line) throw AppException.notFound('Cart item not found');
      // Lowering a quantity is always allowed, even when stock has dropped below it.
      if (quantity > line.quantity) await this.assertQuantityAllowed(tx, line.variantId, quantity);
      await tx.cartItem.update({ where: { id: itemId }, data: { quantity } });
      await this.touch(tx, cartId, owner);
      await this.auditChange(tx, actor, 'cart.update_item', cartId, {
        variantId: line.variantId,
        quantity,
      });
    });
    return this.view(cartId);
  }

  /**
   * Removes a line from the cart. Throws NOT_FOUND when the line is not in the caller's cart.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @param itemId - The cart line.
   * @param actor - Set when an agent makes the change, to audit it.
   * @returns The updated cart.
   */
  async removeItem(owner: CartOwner, itemId: string, actor?: Actor): Promise<Cart> {
    const cartId = await this.requireActiveCartId(owner);
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, cartId);
      const line = await tx.cartItem.findFirst({ where: { id: itemId, cartId } });
      if (!line) throw AppException.notFound('Cart item not found');
      await tx.cartItem.delete({ where: { id: itemId } });
      await this.auditChange(tx, actor, 'cart.remove_item', cartId, { variantId: line.variantId });
    });
    return this.view(cartId);
  }

  /**
   * Makes sure the user has an active cart, creating an empty one if needed.
   *
   * @param actor - The user, and the agent acting for them.
   * @returns The user's cart.
   */
  async openCart(actor: Actor): Promise<Cart> {
    const { userId } = actor;
    const existing = await this.findActiveCartId({ userId });
    if (existing) return this.view(existing);
    const { cartId } = await this.ensureCart({ userId });
    await this.auditChange(this.prisma, actor, 'cart.create', cartId, {});
    return this.view(cartId);
  }

  /**
   * Empties the caller's cart. Does nothing when there is no cart.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @returns The (now empty) cart.
   */
  async clear(owner: CartOwner): Promise<Cart> {
    const cartId = await this.findActiveCartId(owner);
    if (cartId) await this.prisma.cartItem.deleteMany({ where: { cartId } });
    return this.view(cartId);
  }

  /**
   * Folds an anonymous visitor's cart into their account cart after they sign
   * in. Quantities for the same variant are added up (capped at the per-line
   * limit), extra lines beyond the cart limit are dropped, and the anonymous cart
   * is marked MERGED. Stock is not checked here: the cart view flags any shortfall.
   * Never throws: a failed merge is logged and the login still succeeds.
   *
   * @param userId - The user who just signed in.
   * @param anonymousToken - The anonymous cart cookie, if the visitor had one.
   * @returns Resolves once the carts are merged (or there was nothing to merge).
   */
  async mergeAnonymousCart(userId: string, anonymousToken: string | undefined): Promise<void> {
    try {
      const anonymousCartId = await this.findActiveCartId({ anonymousToken });
      if (!anonymousCartId) return;
      const { cartId } = await this.ensureCart({ userId });

      await this.prisma.$transaction(async (tx) => {
        // Lock both carts in id order so concurrent merges can't deadlock.
        for (const id of [anonymousCartId, cartId].sort()) await this.lock(tx, id);
        const incoming = await tx.cartItem.findMany({
          where: { cartId: anonymousCartId },
          orderBy: { createdAt: 'asc' },
        });
        const current = await tx.cartItem.findMany({ where: { cartId } });
        const byVariant = new Map(current.map((line) => [line.variantId, line]));
        let lineCount = current.length;
        for (const line of incoming) {
          const existing = byVariant.get(line.variantId);
          if (existing) {
            const quantity = Math.min(existing.quantity + line.quantity, MAX_CART_LINE_QUANTITY);
            await tx.cartItem.update({ where: { id: existing.id }, data: { quantity } });
          } else if (lineCount < MAX_CART_LINES) {
            await tx.cartItem.create({
              data: { cartId, variantId: line.variantId, quantity: line.quantity },
            });
            lineCount += 1;
          }
        }
        await tx.cart.update({ where: { id: anonymousCartId }, data: { status: 'MERGED' } });
      });
    } catch (error) {
      this.logger.warn({ err: error, userId }, 'Could not merge the anonymous cart at sign-in');
    }
  }

  /**
   * Locks the user's active cart for checkout inside the caller's transaction, so
   * the cart can't change (or be checked out twice) until the transaction ends.
   * A cart that was checked out meanwhile no longer counts as active.
   *
   * @param tx - The open checkout transaction.
   * @param userId - The customer.
   * @returns The locked cart and its lines, or null when the user has no active cart.
   */
  async lockForCheckout(tx: Prisma.TransactionClient, userId: string): Promise<LockedCart | null> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM carts
       WHERE user_id = ${userId}::uuid AND status = 'ACTIVE'
       FOR UPDATE`;
    const cartId = rows[0]?.id;
    if (!cartId) return null;
    const lines = await tx.cartItem.findMany({
      where: { cartId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, variantId: true, quantity: true },
    });
    return { id: cartId, lines };
  }

  /**
   * Marks a cart as checked out inside the checkout transaction. The customer's
   * next cart action starts a fresh cart.
   *
   * @param tx - The open checkout transaction.
   * @param cartId - The cart that became an order.
   * @returns Resolves once the cart is marked CONVERTED.
   */
  async markConverted(tx: Prisma.TransactionClient, cartId: string): Promise<void> {
    await tx.cart.update({ where: { id: cartId }, data: { status: 'CONVERTED' } });
  }

  /**
   * Builds the customer-facing cart from its stored lines and live catalogue data.
   *
   * @param cartId - The cart, or null for "no cart yet".
   * @returns The cart view.
   */
  private async view(cartId: string | null): Promise<Cart> {
    if (!cartId) return buildCartView(null, [], new Map(), new Map());
    const lines = await this.prisma.cartItem.findMany({
      where: { cartId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, variantId: true, quantity: true },
    });
    const variantIds = lines.map((line) => line.variantId);
    const [snapshots, stock] = await Promise.all([
      this.products.getVariantSnapshots(variantIds),
      this.inventory.getQuantities(variantIds),
    ]);
    return buildCartView(cartId, lines, snapshots, stock);
  }

  /**
   * Finds the owner's active cart without creating one. Expired anonymous carts
   * and malformed tokens count as no cart.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @returns The cart id, or null.
   */
  private async findActiveCartId(owner: CartOwner): Promise<string | null> {
    if ('userId' in owner) {
      const cart = await this.prisma.cart.findFirst({
        where: { userId: owner.userId, status: 'ACTIVE' },
        select: { id: true },
      });
      return cart?.id ?? null;
    }
    if (!owner.anonymousToken || !TOKEN_PATTERN.test(owner.anonymousToken)) return null;
    const cart = await this.prisma.cart.findFirst({
      where: {
        anonymousTokenHash: hashCartToken(owner.anonymousToken),
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    return cart?.id ?? null;
  }

  /**
   * Like findActiveCartId, but throws NOT_FOUND when there is no cart (for
   * changes to a line that can't exist without one).
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @returns The cart id.
   */
  private async requireActiveCartId(owner: CartOwner): Promise<string> {
    const cartId = await this.findActiveCartId(owner);
    if (!cartId) throw AppException.notFound('Cart item not found');
    return cartId;
  }

  /**
   * Returns the owner's active cart, creating it when needed. A user's cart is
   * protected by a unique index, so a concurrent create is resolved by reading
   * the winner. A new anonymous cart gets a fresh random token.
   *
   * @param owner - The signed-in user or anonymous visitor.
   * @returns The cart id, plus the new token when an anonymous cart was created.
   */
  private async ensureCart(owner: CartOwner): Promise<{ cartId: string; anonymousToken?: string }> {
    const existing = await this.findActiveCartId(owner);
    if (existing) return { cartId: existing };

    if ('userId' in owner) {
      try {
        const cart = await this.prisma.cart.create({ data: { userId: owner.userId } });
        return { cartId: cart.id };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const winner = await this.findActiveCartId(owner);
          if (winner) return { cartId: winner };
        }
        throw error;
      }
    }

    const anonymousToken = randomBytes(32).toString('base64url');
    const cart = await this.prisma.cart.create({
      data: { anonymousTokenHash: hashCartToken(anonymousToken), expiresAt: anonymousExpiry() },
    });
    return { cartId: cart.id, anonymousToken };
  }

  /**
   * Takes the cart's row lock for the rest of the transaction, serializing every
   * change to one cart.
   *
   * @param tx - The open transaction.
   * @param cartId - The cart to lock.
   * @returns Resolves once the lock is held.
   */
  private async lock(tx: Prisma.TransactionClient, cartId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM carts WHERE id = ${cartId}::uuid FOR UPDATE`;
  }

  /**
   * Records a cart change made by an agent in the audit log. Customers' own cart changes
   * are not audited.
   *
   * @param db - The transaction that makes the change.
   * @param actor - Who made it, if it came from an agent.
   * @param action - What was done, e.g. "cart.add_item".
   * @param cartId - The cart.
   * @param metadata - The variant and quantity.
   * @returns Resolves once the entry is written (or not needed).
   */
  private async auditChange(
    db: Prisma.TransactionClient,
    actor: Actor | undefined,
    action: string,
    cartId: string,
    metadata: { variantId?: string; quantity?: number },
  ): Promise<void> {
    if (!actor) return;
    const { variantId } = metadata;
    const variant =
      variantId && (await this.products.getVariantSnapshots([variantId], db)).get(variantId);
    await this.audit.record(db, actor, {
      action,
      entityType: 'cart',
      entityId: cartId,
      ...(variant
        ? { entityLabel: variantLabel(variant.productName, variant.variantName, variant.sku) }
        : {}),
      metadata,
    });
  }

  /**
   * Records a change to the cart; anonymous carts get their expiry pushed back.
   *
   * @param tx - The open transaction.
   * @param cartId - The cart that changed.
   * @param owner - Its owner.
   * @returns Resolves once the cart is updated.
   */
  private async touch(
    tx: Prisma.TransactionClient,
    cartId: string,
    owner: CartOwner,
  ): Promise<void> {
    await tx.cart.update({
      where: { id: cartId },
      data: 'userId' in owner ? { updatedAt: new Date() } : { expiresAt: anonymousExpiry() },
    });
  }

  /**
   * Throws CONFLICT when the quantity exceeds the per-line limit or the units in stock.
   *
   * @param tx - The open transaction.
   * @param variantId - The variant.
   * @param quantity - The line's new total quantity.
   * @returns Resolves when the quantity is allowed.
   */
  private async assertQuantityAllowed(
    tx: Prisma.TransactionClient,
    variantId: string,
    quantity: number,
  ): Promise<void> {
    if (quantity > MAX_CART_LINE_QUANTITY) {
      throw AppException.conflict(`You can buy at most ${MAX_CART_LINE_QUANTITY} of one item`, [
        { path: 'quantity', message: `at most ${MAX_CART_LINE_QUANTITY}` },
      ]);
    }
    const available = (await this.inventory.getQuantities([variantId], tx)).get(variantId) ?? 0;
    if (quantity > available) {
      throw AppException.conflict(
        available === 0 ? 'This item is out of stock' : `Only ${available} left in stock`,
        [{ path: 'quantity', message: `at most ${available} available` }],
      );
    }
  }

  /**
   * Throws CONFLICT when the cart already holds items priced in another currency.
   *
   * @param tx - The open transaction.
   * @param lines - The cart's current lines.
   * @param currency - The currency of the variant being added.
   * @returns Resolves when the currencies match (or the cart is empty).
   */
  private async assertSameCurrency(
    tx: Prisma.TransactionClient,
    lines: readonly { variantId: string }[],
    currency: string,
  ): Promise<void> {
    if (lines.length === 0) return;
    const snapshots = await this.products.getVariantSnapshots(
      lines.map((line) => line.variantId),
      tx,
    );
    const other = [...snapshots.values()].find((snapshot) => snapshot.currency !== currency);
    if (other) {
      throw AppException.conflict(`This cart is priced in ${other.currency}`);
    }
  }
}

/**
 * Hashes an anonymous cart token for storage and lookup.
 *
 * @param token - The secret cookie token.
 * @returns The SHA-256 digest, hex-encoded.
 */
function hashCartToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Computes when an anonymous cart lapses if left untouched.
 *
 * @returns The expiry time, ANONYMOUS_CART_TTL_DAYS from now.
 */
function anonymousExpiry(): Date {
  return new Date(Date.now() + ANONYMOUS_CART_TTL_DAYS * 86_400_000);
}
