import { Injectable } from '@nestjs/common';
import type {
  CreateInventoryAdjustmentRequest,
  InventoryAdjustment,
  InventoryAdjustmentReason,
  Paginated,
  PaginationQuery,
} from '@cartizen/contracts';
import { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { variantLabel } from '../audit/audit-label.js';
import { AuditService } from '../audit/audit.service.js';

/** One variant and how many units of it. */
export type StockLine = { variantId: string; quantity: number };

export type ReservationResult = { ok: true } | { ok: false; variantId: string; available: number };

type AdjustmentInput = {
  delta: number;
  reason: InventoryAdjustmentReason;
  note?: string | undefined;
};

/**
 * Owns stock levels. Reads are never cached: availability must be current.
 * Every change goes through an atomic conditional update and is recorded as an
 * InventoryAdjustment, so stock can never go negative and its history is complete.
 */
@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Fetches current available quantities, never from cache. Variants without
   * an inventory row are left out, which means zero stock.
   *
   * @param variantIds - The variant ids to look up.
   * @param db - The open transaction to read in, when called from one.
   * @returns A map from variant id to available quantity.
   */
  async getQuantities(
    variantIds: readonly string[],
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Map<string, number>> {
    if (variantIds.length === 0) return new Map();
    const rows = await db.inventory.findMany({
      where: { variantId: { in: [...variantIds] } },
      select: { variantId: true, availableQuantity: true },
    });
    return new Map(rows.map((row) => [row.variantId, row.availableQuantity]));
  }

  /**
   * Creates the inventory row for a new variant inside the caller's transaction.
   * Starting stock above zero is recorded as a RESTOCK adjustment.
   *
   * @param tx - The open transaction that created the variant.
   * @param variantId - The new variant.
   * @param quantity - Starting stock.
   * @param actor - Who created the variant.
   * @returns Resolves once the row (and any adjustment) is written.
   */
  async initialize(
    tx: Prisma.TransactionClient,
    variantId: string,
    quantity: number,
    actor: Actor,
  ): Promise<void> {
    await tx.inventory.create({ data: { variantId, availableQuantity: quantity } });
    if (quantity > 0) {
      await tx.inventoryAdjustment.create({
        data: {
          variantId,
          actorId: actor.userId,
          delta: quantity,
          quantityAfter: quantity,
          reason: 'RESTOCK',
          note: 'Initial stock',
        },
      });
    }
  }

  /**
   * Adds or removes stock atomically and records the adjustment and an audit
   * entry in the same transaction. Throws NOT_FOUND for unknown variants and
   * CONFLICT when the change would take stock below zero.
   *
   * @param variantId - The variant to adjust.
   * @param input - The signed change, reason and optional note.
   * @param actor - The admin making the change.
   * @returns The recorded adjustment.
   */
  async adjust(
    variantId: string,
    input: CreateInventoryAdjustmentRequest,
    actor: Actor,
  ): Promise<InventoryAdjustment> {
    const adjustment = await this.prisma.$transaction(async (tx) => {
      const quantityAfter = await this.applyDelta(tx, variantId, input.delta);
      const row = await this.record(tx, variantId, quantityAfter, input, actor);
      // Only names the variant in the log; stock rules never depend on catalogue data.
      const { variant } = await tx.inventory.findUniqueOrThrow({
        where: { variantId },
        select: {
          variant: { select: { name: true, sku: true, product: { select: { name: true } } } },
        },
      });
      await this.audit.record(tx, actor, {
        action: 'inventory.adjust',
        entityType: 'variant',
        entityId: variantId,
        entityLabel: variantLabel(variant.product.name, variant.name, variant.sku),
        metadata: { delta: input.delta, quantityAfter, reason: input.reason },
      });
      return row;
    });
    return adjustment;
  }

  /**
   * Takes stock for an order inside the caller's checkout transaction, with one
   * conditional UPDATE per line so concurrent checkouts can never oversell.
   * Lines are processed in variant-id order so two checkouts lock rows in the same
   * order and can't deadlock. Stops at the first line that can't be filled; the
   * caller must then roll back the whole transaction.
   *
   * @param tx - The open checkout transaction.
   * @param orderId - The order taking the stock, recorded on each movement.
   * @param lines - The variants and quantities to take.
   * @param actorId - The customer placing the order.
   * @returns Every line reserved (`ok: true`), or the first short line with the units actually available.
   */
  async reserve(
    tx: Prisma.TransactionClient,
    orderId: string,
    lines: readonly StockLine[],
    actorId: string,
  ): Promise<ReservationResult> {
    for (const line of [...lines].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const rows = await tx.$queryRaw<{ available_quantity: number }[]>`
        UPDATE inventory
           SET available_quantity = available_quantity - ${line.quantity}, updated_at = now()
         WHERE variant_id = ${line.variantId}::uuid
           AND available_quantity >= ${line.quantity}
        RETURNING available_quantity`;
      const updated = rows[0];
      if (!updated) {
        const current = await tx.inventory.findUnique({
          where: { variantId: line.variantId },
          select: { availableQuantity: true },
        });
        return { ok: false, variantId: line.variantId, available: current?.availableQuantity ?? 0 };
      }
      await tx.inventoryAdjustment.create({
        data: {
          variantId: line.variantId,
          orderId,
          actorId,
          delta: -line.quantity,
          quantityAfter: updated.available_quantity,
          reason: 'ORDER_PLACED',
        },
      });
    }
    return { ok: true };
  }

  /**
   * Puts an order's stock back (cancelled or expired before payment) inside the
   * caller's transaction, recording an ORDER_RELEASED movement per line.
   *
   * @param tx - The open transaction that changed the order's status.
   * @param orderId - The order giving the stock back.
   * @param lines - The variants and quantities to return.
   * @param actorId - Who cancelled the order, or null for the system (expiry).
   * @returns Resolves once every line is restocked.
   */
  async release(
    tx: Prisma.TransactionClient,
    orderId: string,
    lines: readonly StockLine[],
    actorId: string | null,
  ): Promise<void> {
    for (const line of [...lines].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      await tx.inventory.createMany({
        data: [{ variantId: line.variantId }],
        skipDuplicates: true,
      });
      const rows = await tx.$queryRaw<{ available_quantity: number }[]>`
        UPDATE inventory
           SET available_quantity = available_quantity + ${line.quantity}, updated_at = now()
         WHERE variant_id = ${line.variantId}::uuid
        RETURNING available_quantity`;
      await tx.inventoryAdjustment.create({
        data: {
          variantId: line.variantId,
          orderId,
          actorId,
          delta: line.quantity,
          quantityAfter: rows[0]?.available_quantity ?? line.quantity,
          reason: 'ORDER_RELEASED',
        },
      });
    }
  }

  /**
   * Lists a variant's stock history, newest first.
   *
   * @param variantId - The variant.
   * @param query - Pagination.
   * @returns One page of adjustments with the total count.
   */
  async listAdjustments(
    variantId: string,
    query: PaginationQuery,
  ): Promise<Paginated<InventoryAdjustment>> {
    const where = { variantId };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.inventoryAdjustment.count({ where }),
      this.prisma.inventoryAdjustment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { actor: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      items: rows.map(toAdjustment),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Applies a stock change with one conditional UPDATE, so concurrent changes
   * can never oversell or go negative. Never read-then-write.
   *
   * @param tx - The open transaction.
   * @param variantId - The variant.
   * @param delta - Units to add (positive) or remove (negative).
   * @returns The quantity after the change.
   */
  private async applyDelta(
    tx: Prisma.TransactionClient,
    variantId: string,
    delta: number,
  ): Promise<number> {
    // Variants made before inventory tracking may lack a row; create it at zero.
    try {
      await tx.inventory.createMany({ data: [{ variantId }], skipDuplicates: true });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw AppException.notFound('Variant not found');
      }
      throw error;
    }
    const rows = await tx.$queryRaw<{ available_quantity: number }[]>`
      UPDATE inventory
         SET available_quantity = available_quantity + ${delta}, updated_at = now()
       WHERE variant_id = ${variantId}::uuid
         AND available_quantity + ${delta} >= 0
      RETURNING available_quantity`;
    const updated = rows[0];
    if (!updated) {
      throw AppException.conflict('Not enough stock for this adjustment', [
        { path: 'delta', message: 'would make stock negative' },
      ]);
    }
    return updated.available_quantity;
  }

  /**
   * Writes the adjustment row.
   *
   * @param tx - The open transaction.
   * @param variantId - The variant.
   * @param quantityAfter - Stock after the change.
   * @param input - The change, reason and note.
   * @param actor - Who made it.
   * @returns The adjustment in its public shape.
   */
  private async record(
    tx: Prisma.TransactionClient,
    variantId: string,
    quantityAfter: number,
    input: AdjustmentInput,
    actor: Actor,
  ): Promise<InventoryAdjustment> {
    const row = await tx.inventoryAdjustment.create({
      data: {
        variantId,
        actorId: actor.userId,
        delta: input.delta,
        quantityAfter,
        reason: input.reason,
        note: input.note ?? null,
      },
      include: { actor: { select: { id: true, name: true } } },
    });
    return toAdjustment(row);
  }
}

type AdjustmentRow = {
  id: string;
  variantId: string;
  delta: number;
  quantityAfter: number;
  reason: InventoryAdjustmentReason;
  note: string | null;
  orderId: string | null;
  createdAt: Date;
  actor: { id: string; name: string } | null;
};

/**
 * Maps an adjustment row to its public shape.
 *
 * @param row - The adjustment with its actor's id and name.
 * @returns The adjustment as returned by the admin API.
 */
function toAdjustment(row: AdjustmentRow): InventoryAdjustment {
  return {
    id: row.id,
    variantId: row.variantId,
    delta: row.delta,
    quantityAfter: row.quantityAfter,
    reason: row.reason,
    note: row.note,
    orderId: row.orderId,
    actor: row.actor,
    createdAt: row.createdAt.toISOString(),
  };
}
