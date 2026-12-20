'use client';

import type { AgentCheckout, Order } from '@cartizen/contracts';
import { ChevronLeft, Clock } from 'lucide-react';
import Link from 'next/link';
import { AddressText } from '@/components/address/address-text';
import { CancelOrder } from '@/components/order/cancel-order';
import { Countdown, useSecondsLeft } from '@/components/order/countdown';
import { LineItems } from '@/components/order/line-items';
import { type HistoryEntry, StatusHistory } from '@/components/order/status-history';
import { Totals } from '@/components/order/totals';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { orderStatusLabel, StatusBadge } from '@/components/ui/status-badge';
import { useOrder, useOrderAgentCheckout, useOrderPayment } from '@/lib/api/queries';
import { count, date, price, time } from '@/lib/format';

const SECTION_TITLE = 'text-xl leading-tight tracking-[-0.02em]';

/**
 * Tells an order's history, starting with the agent when one prepared it.
 *
 * @param order - The order.
 * @param checkout - The agent checkout it came from, if any.
 * @returns The entries, oldest first.
 */
function historyOf(order: Order, checkout: AgentCheckout | null | undefined): HistoryEntry[] {
  const events = order.events.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [
    ...(checkout
      ? [{ title: 'Prepared by an agent', at: checkout.createdAt, detail: checkout.agent.name }]
      : []),
    ...events.map(({ toStatus, createdAt: at, reason }) => {
      if (toStatus === 'PENDING_PAYMENT') {
        return { title: checkout ? 'Confirmed' : 'Placed', at, detail: 'by you' };
      }
      const byRazorpay = toStatus === 'PAID' || toStatus === 'REFUNDED';
      return { title: orderStatusLabel(toStatus), at, detail: byRazorpay ? 'Razorpay' : reason };
    }),
  ];
}

/**
 * Asks to pay for an order while its items are held.
 *
 * @param props - The order, which awaits payment.
 * @returns The banner, or nothing once the time is up.
 */
function PayBanner({ order }: { order: Order }) {
  const secondsLeft = useSecondsLeft(order.expiresAt);
  if (!order.expiresAt || !secondsLeft) return null;
  return (
    <div className="flex flex-col gap-4 rounded-md border border-warning bg-warning-surface p-5 md:flex-row md:items-center">
      <div className="flex flex-1 gap-3">
        <Clock className="size-5 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="font-semibold">
            <Countdown seconds={secondsLeft} /> left to pay
          </p>
          <p className="text-sm text-warning">
            Your items are held until {time(order.expiresAt)}. After that the order expires.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button asChild className="flex-1">
          <Link href={`/orders/${order.id}/pay`}>Pay now</Link>
        </Button>
        <CancelOrder
          orderId={order.id}
          trigger={
            <Button variant="destructive" className="flex-1 bg-background">
              Cancel order
            </Button>
          }
        />
      </div>
    </div>
  );
}

/**
 * One order: items, address, what can still be done and what happened.
 *
 * @param props - The order's id.
 * @returns The page's content.
 */
export function OrderView({ orderId }: { orderId: string }) {
  const { data: order, error, refetch } = useOrder(orderId, 5000);
  const { data: checkout } = useOrderAgentCheckout(orderId);
  const lapsed = order?.status === 'EXPIRED' || order?.status === 'CANCELLED';
  const { data: payment } = useOrderPayment(orderId, lapsed);
  const back = (
    <Link
      href="/account/orders"
      className="-ml-1 flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Orders
    </Link>
  );
  if (!order) {
    return (
      <>
        {back}
        <LoadState
          what="Your order"
          error={error}
          onRetry={refetch}
          back={
            <Button asChild>
              <Link href="/account/orders">See your orders</Link>
            </Button>
          }
        />
      </>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        {back}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="tok text-[28px] leading-tight font-extrabold tracking-[-0.03em] lg:text-[40px]">
            {order.orderNumber}
          </h1>
          <StatusBadge order={order.status} />
        </div>
        <p className="num pt-2 text-[15px] text-muted-foreground">
          Placed {date(order.placedAt)} · {count(order.itemCount, 'item')} · {price(order.total)}
        </p>
      </div>
      {order.status === 'PENDING_PAYMENT' && <PayBanner order={order} />}
      {payment && payment.status !== 'CREATED' && (
        <Notice kind="info">
          Your payment arrived after this order closed, so{' '}
          {payment.status === 'REFUNDED' ? 'we refunded' : 'we’ll refund'} the full{' '}
          {price(payment.amount)} through Razorpay.
        </Notice>
      )}
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
        <section>
          <h2 className={SECTION_TITLE}>Items</h2>
          <LineItems items={order.items} linked />
          <div className="pt-5">
            <Totals
              itemCount={order.itemCount}
              subtotal={order.subtotal}
              shipping={order.shipping}
              total={order.total}
            />
          </div>
        </section>
        <div className="flex flex-col gap-8 lg:gap-10">
          <section className="flex flex-col gap-3">
            <h2 className={SECTION_TITLE}>Deliver to</h2>
            <AddressText address={order.shippingAddress} />
          </section>
          <section className="flex flex-col gap-4">
            <h2 className={SECTION_TITLE}>Status history</h2>
            <StatusHistory entries={historyOf(order, checkout)} />
          </section>
        </div>
      </div>
    </div>
  );
}
