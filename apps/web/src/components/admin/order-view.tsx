'use client';

import type {
  AdminOrder,
  AdminOrderPaymentResponse,
  AdminOrderStatusUpdate,
} from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AddressText } from '@/components/address/address-text';
import { LineItems } from '@/components/order/line-items';
import { type HistoryEntry, StatusHistory } from '@/components/order/status-history';
import { Totals } from '@/components/order/totals';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { StatusBadge } from '@/components/ui/status-badge';
import { toastError } from '@/components/ui/toast';
import { useAdminOrder, useAdminPayment } from '@/lib/api/admin';
import { api } from '@/lib/api/client';
import { count, dateTime, price } from '@/lib/format';
import { AdminPage, Card, LINK, SMALL_FIELD } from './parts';

const EVENT_TITLES = {
  PENDING_PAYMENT: 'Order placed',
  PAID: 'Payment confirmed',
  FULFILLED: 'Marked fulfilled',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  REFUNDED: 'Refunded',
};

/**
 * Tells an order's history with who did what.
 *
 * @param order - The order.
 * @param payment - Its payment, if any.
 * @returns The entries, oldest first.
 */
function historyOf(
  order: AdminOrder,
  payment: AdminOrderPaymentResponse['payment'] | undefined,
): HistoryEntry[] {
  return order.events
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(({ toStatus, createdAt, actor, reason }) => {
      const byRazorpay = toStatus === 'PAID' || toStatus === 'REFUNDED';
      const id = toStatus === 'PAID' ? payment?.providerPaymentId : payment?.providerRefundId;
      const customer = actor?.id === order.customer.id ? ' (customer)' : '';
      return {
        title: EVENT_TITLES[toStatus],
        at: createdAt,
        detail: `by ${byRazorpay ? 'Razorpay' : actor ? actor.name + customer : 'System'}`,
        note: byRazorpay
          ? payment &&
            id &&
            `${toStatus === 'PAID' ? 'Payment' : 'Refund'} ${id} · ${price(payment.amount)}`
          : reason,
      };
    });
}

/**
 * One order with its customer and what can be done next.
 *
 * @param props - The order's id.
 * @returns The page.
 */
export function AdminOrderView({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient();
  const { data: order, error, refetch } = useAdminOrder(orderId);
  const { data: paymentAnswer } = useAdminPayment(orderId);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const payment = paymentAnswer?.payment;

  const update = useMutation({
    mutationFn: (body: AdminOrderStatusUpdate) =>
      api<AdminOrder>('POST', `/admin/orders/${orderId}/status`, body),
    onError: (failure) => toastError('Couldn’t change the order', failure),
    // Also after a failure: somebody else, or the customer, may have changed it.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  const trail = [{ href: '/admin/orders', label: 'Orders' }, { label: 'Detail' }];
  if (!order) {
    return (
      <AdminPage title="Order" trail={trail}>
        <LoadState what="The order" error={error} onRetry={refetch} />
      </AdminPage>
    );
  }
  const skus = new Map(order.items.map((item) => [item.variantId, item.sku]));
  const lapsed = order.status === 'CANCELLED' || order.status === 'EXPIRED';
  return (
    <AdminPage
      trail={trail}
      title={
        <>
          <span className="tok">{order.orderNumber}</span>
          <StatusBadge order={order.status} />
        </>
      }
      meta={`${dateTime(order.placedAt)} · ${count(order.itemCount, 'item')} · ${price(order.total)}`}
      action={
        // Paid orders are refunded in Razorpay instead.
        order.status === 'PENDING_PAYMENT' && (
          <ConfirmDialog
            trigger={
              <Button variant="destructive" size="sm">
                Cancel order
              </Button>
            }
            title="Cancel this order?"
            description="Its items go back into stock. This can’t be undone."
            cancelLabel="Keep order"
            confirmLabel="Cancel order"
            busyLabel="Cancelling…"
            onConfirm={() =>
              update.mutateAsync({
                status: 'CANCELLED',
                ...(reason.trim() ? { reason: reason.trim() } : {}),
              })
            }
          >
            <Field
              label="Reason (optional)"
              hint="The customer sees this in the order history."
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </ConfirmDialog>
        )
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
        <div className="contents flex-col gap-4 lg:flex">
          <div className="order-2 min-w-0">
            <Card title="Items">
              <LineItems
                items={order.items}
                note={(line) => <span className="tok">SKU {skus.get(line.variantId)}</span>}
              />
              <Totals
                itemCount={order.itemCount}
                subtotal={order.subtotal}
                shipping={order.shipping}
                total={order.total}
              />
            </Card>
          </div>
          <div className="order-4 min-w-0">
            <Card title="History">
              <StatusHistory entries={historyOf(order, payment)} />
            </Card>
          </div>
        </div>
        <div className="contents flex-col gap-4 lg:flex">
          {order.status === 'PAID' && (
            <Card title="Fulfil this order">
              <p className="text-muted-foreground">
                Paid. Mark it fulfilled when it has left the warehouse.
              </p>
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (update.isPending) return;
                  update.mutate({
                    status: 'FULFILLED',
                    ...(note.trim() ? { reason: note.trim() } : {}),
                  });
                }}
              >
                <Field
                  label="Note (optional)"
                  hint="The customer sees this in the order history, for example the courier."
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className={SMALL_FIELD}
                />
                <Button type="submit" size="sm" loading={update.isPending && 'Saving…'}>
                  Mark as fulfilled
                </Button>
              </form>
              <p className="text-[13px] text-muted-foreground">
                Refunds are made in Razorpay; the order turns Refunded when Razorpay tells us.
              </p>
            </Card>
          )}
          {lapsed && payment && payment.status !== 'CREATED' && (
            <Notice kind={payment.status === 'REFUNDED' ? 'info' : 'warning'}>
              A payment of {price(payment.amount)} arrived after this order closed.{' '}
              {payment.status === 'REFUNDED' ? 'It was refunded.' : 'Its refund is on the way.'}
            </Notice>
          )}
          <div className="order-3 grid gap-4 md:grid-cols-2 lg:grid-cols-1">
            <Card title="Customer">
              <div className="flex flex-col gap-1 text-[15px]">
                <span>{order.customer.name}</span>
                <a href={`mailto:${order.customer.email}`} className={`w-fit break-all ${LINK}`}>
                  {order.customer.email}
                </a>
              </div>
            </Card>
            <Card title="Deliver to">
              <AddressText address={order.shippingAddress} />
            </Card>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
