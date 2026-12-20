import { Injectable } from '@nestjs/common';
import type {
  AdminOrder,
  AdminOrderListQuery,
  AdminOrderSummary,
  Order,
  OrderListQuery,
  OrderStatus,
  OrderSummary,
  Paginated,
} from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { decideTransition, type OrderActor } from './order-state.js';
import {
  ORDER_INCLUDE,
  type OrderRow,
  toAdminOrder,
  toAdminOrderSummary,
  toOrder,
  toOrderSummary,
} from './order.mapper.js';

const SUMMARY_INCLUDE = {
  items: { take: 1, orderBy: { createdAt: 'asc' }, select: { imageUrl: true } },
  user: { select: { id: true, email: true, name: true } },
} satisfies Prisma.OrderInclude;

/** Who is changing an order's status, for the state machine and the history. */
type StatusChanger = { role: OrderActor; userId: string | null };

/**
 * Order history for customers and admins, and every order status change. Each
 * change goes through the order state machine, is applied with a conditional
 * update under a row lock, is recorded in the order's history, and releases
 * the stock of unpaid orders that are cancelled or expire.
 */
@Injectable()
export class OrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Lists the customer's own orders, newest first.
   *
   * @param userId - The customer.
   * @param query - Optional status filter and pagination.
   * @returns One page of order summaries with the total count.
   */
  async listForCustomer(userId: string, query: OrderListQuery): Promise<Paginated<OrderSummary>> {
    const where: Prisma.OrderWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: SUMMARY_INCLUDE,
      }),
    ]);
    return { items: rows.map(toOrderSummary), page: query.page, pageSize: query.pageSize, total };
  }

  /**
   * Fetches one of the customer's own orders. Throws NOT_FOUND for unknown
   * orders and for other customers' orders alike.
   *
   * @param userId - The customer.
   * @param orderId - The order id.
   * @returns The order with items, totals, address and status history.
   */
  async getForCustomer(userId: string, orderId: string): Promise<Order> {
    const row = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: ORDER_INCLUDE,
    });
    if (!row) throw AppException.notFound('Order not found');
    return toOrder(row);
  }

  /**
   * Fetches one of the customer's own orders by its order number. Throws NOT_FOUND like
   * getForCustomer.
   *
   * @param userId - The customer.
   * @param orderNumber - The order number, e.g. "CZ-20261219-7KQ4M2".
   * @returns The order.
   */
  async getByNumberForCustomer(userId: string, orderNumber: string): Promise<Order> {
    const row = await this.prisma.order.findFirst({
      where: { orderNumber, userId },
      include: ORDER_INCLUDE,
    });
    if (!row) throw AppException.notFound('Order not found');
    return toOrder(row);
  }

  /**
   * Cancels one of the customer's own unpaid orders and puts its stock back.
   * Throws NOT_FOUND for orders the customer doesn't own and CONFLICT when the
   * order can no longer be cancelled (e.g. it is paid).
   *
   * @param userId - The customer.
   * @param orderId - The order id.
   * @param reason - Optional reason, kept in the order's history.
   * @returns The cancelled order.
   */
  async cancelForCustomer(userId: string, orderId: string, reason?: string): Promise<Order> {
    const owned = await this.prisma.order.count({ where: { id: orderId, userId } });
    if (owned === 0) throw AppException.notFound('Order not found');
    const row = await this.changeStatus(orderId, 'CANCELLED', { role: 'customer', userId }, reason);
    return toOrder(row);
  }

  /**
   * Lists all orders for admins, newest first, filtered by status or by
   * order number / customer email.
   *
   * @param query - Filters and pagination.
   * @returns One page of order summaries with customers, and the total count.
   */
  async listForAdmin(query: AdminOrderListQuery): Promise<Paginated<AdminOrderSummary>> {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { orderNumber: { contains: query.q, mode: 'insensitive' } },
              { user: { email: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: SUMMARY_INCLUDE,
      }),
    ]);
    return {
      items: rows.map(toAdminOrderSummary),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Fetches any order for admins. Throws NOT_FOUND for unknown ids.
   *
   * @param orderId - The order id.
   * @returns The order with its customer and full status history.
   */
  async getForAdmin(orderId: string): Promise<AdminOrder> {
    const row = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });
    if (!row) throw AppException.notFound('Order not found');
    return toAdminOrder(row);
  }

  /**
   * Changes an order's status on an admin's behalf (fulfil, or cancel an unpaid
   * order) and records it in the audit log. Throws NOT_FOUND for unknown orders
   * and CONFLICT for changes the state machine doesn't allow.
   *
   * @param orderId - The order id.
   * @param status - The target status.
   * @param actor - The admin and request id.
   * @param reason - Optional reason, kept in the order's history.
   * @returns The order after the change.
   */
  async updateStatusForAdmin(
    orderId: string,
    status: OrderStatus,
    actor: Actor,
    reason?: string,
  ): Promise<AdminOrder> {
    const row = await this.changeStatus(
      orderId,
      status,
      { role: 'admin', userId: actor.userId },
      reason,
      async (tx, from) => {
        const { orderNumber } = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          select: { orderNumber: true },
        });
        await this.audit.record(tx, actor, {
          action: 'order.status_change',
          entityType: 'order',
          entityId: orderId,
          entityLabel: orderNumber,
          metadata: { from, to: status, ...(reason ? { reason } : {}) },
        });
      },
    );
    return toAdminOrder(row);
  }

  /**
   * Expires unpaid orders whose payment window has passed and releases their
   * stock. Safe to run from several instances at once: each order changes
   * under its own row lock, and one that was paid or cancelled meanwhile is skipped.
   *
   * @param limit - The most orders to expire in one run.
   * @returns How many orders were expired.
   */
  async expireStale(limit = 100): Promise<number> {
    const due = await this.prisma.order.findMany({
      where: { status: 'PENDING_PAYMENT', expiresAt: { lte: new Date() } },
      orderBy: { expiresAt: 'asc' },
      take: limit,
      select: { id: true },
    });
    let expired = 0;
    for (const { id } of due) {
      try {
        await this.changeStatus(
          id,
          'EXPIRED',
          { role: 'system', userId: null },
          'Payment window ended',
        );
        expired += 1;
      } catch (error) {
        // Paid or cancelled since we listed it: nothing to do.
        if (!(error instanceof AppException && error.code === 'CONFLICT')) throw error;
      }
    }
    return expired;
  }

  /**
   * Records a confirmed payment or refund on the order, inside the caller's transaction
   * so it commits together with the payment record. An order that can't take the change
   * (e.g. paid after it expired) is left as it is.
   *
   * @param tx - The open transaction.
   * @param orderId - The order.
   * @param status - PAID, or REFUNDED after a full refund.
   * @returns True when the order changed, false when its status doesn't allow it.
   */
  async applyPayment(
    tx: Prisma.TransactionClient,
    orderId: string,
    status: 'PAID' | 'REFUNDED',
  ): Promise<boolean> {
    const reason = status === 'PAID' ? 'Payment received' : 'Payment refunded';
    try {
      await this.applyStatus(tx, orderId, status, { role: 'system', userId: null }, reason);
      return true;
    } catch (error) {
      // The state machine refuses before anything is written, so the transaction is intact.
      if (error instanceof AppException && error.code === 'CONFLICT') return false;
      throw error;
    }
  }

  /**
   * Applies one status change in its own transaction, together with any extra step
   * (e.g. audit). Throws like applyStatus.
   *
   * @param orderId - The order.
   * @param to - The target status.
   * @param by - Who is making the change.
   * @param reason - Optional reason for the history.
   * @param extra - Optional extra work inside the transaction, given the previous status.
   * @returns The order after the change.
   */
  private async changeStatus(
    orderId: string,
    to: OrderStatus,
    by: StatusChanger,
    reason?: string,
    extra?: (tx: Prisma.TransactionClient, from: OrderStatus) => Promise<void>,
  ): Promise<OrderRow> {
    return this.prisma.$transaction(async (tx) => {
      const from = await this.applyStatus(tx, orderId, to, by, reason);
      if (extra) await extra(tx, from);
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: ORDER_INCLUDE });
    });
  }

  /**
   * Applies one status change: locks the order, asks the state machine, updates the
   * status and its timestamp, records the history entry and releases stock when
   * required. Throws NOT_FOUND for unknown orders and CONFLICT for forbidden changes,
   * both before writing anything.
   *
   * @param tx - The open transaction.
   * @param orderId - The order.
   * @param to - The target status.
   * @param by - Who is making the change.
   * @param reason - Optional reason for the history.
   * @returns The status before the change.
   */
  private async applyStatus(
    tx: Prisma.TransactionClient,
    orderId: string,
    to: OrderStatus,
    by: StatusChanger,
    reason?: string,
  ): Promise<OrderStatus> {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: { select: { variantId: true, quantity: true } } },
    });
    if (!order) throw AppException.notFound('Order not found');

    const decision = decideTransition(order.status, to, by.role);
    if (!decision.allowed) throw AppException.conflict(decision.reason);

    const now = new Date();
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: to,
        ...(to === 'PAID' ? { paidAt: now } : {}),
        ...(to === 'FULFILLED' ? { fulfilledAt: now } : {}),
        ...(to === 'CANCELLED' ? { cancelledAt: now } : {}),
      },
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        fromStatus: order.status,
        toStatus: to,
        actorId: by.userId,
        reason: reason ?? null,
      },
    });
    if (decision.releasesStock) {
      await this.inventory.release(tx, orderId, order.items, by.userId);
    }
    return order.status;
  }
}
