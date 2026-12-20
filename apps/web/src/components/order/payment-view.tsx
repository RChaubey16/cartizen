'use client';

import type { Order, PaymentSession } from '@cartizen/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  CircleAlert,
  Clock,
  LoaderCircle,
  Lock,
  type LucideIcon,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { queryKeys, useOrder, useOrderPayment, useUser } from '@/lib/api/queries';
import { cn } from '@/lib/cn';
import { count, price, time } from '@/lib/format';
import { openPaymentWindow } from '@/lib/razorpay';
import { Countdown, useSecondsLeft } from './countdown';
import { LineItems } from './line-items';
import { Totals } from './totals';

/** After this long without news, say that it takes longer than usual. */
const SLOW_AFTER_MS = 30_000;

type Phase = 'ready' | 'opening' | 'confirming' | 'slow' | 'closed' | 'failed' | 'unavailable';

type StateProps = {
  tone?: 'plain' | 'wait' | 'bad';
  icon: LucideIcon;
  spin?: boolean;
  label: string;
  title: string;
  children: ReactNode;
  hint?: string;
  actions: ReactNode;
};

/**
 * One state of the payment, in place of the pay button.
 *
 * @param props - The label, the title, what it means and what to do next.
 * @returns The card.
 */
function State({
  tone = 'plain',
  icon: Icon,
  spin = false,
  label,
  title,
  children,
  hint,
  actions,
}: StateProps) {
  return (
    <section
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-md border p-6',
        tone === 'bad' && 'border-destructive bg-destructive/5',
      )}
    >
      <span
        className={cn(
          'inline-flex h-6 w-fit items-center gap-1.5 rounded-full bg-secondary px-2.5 text-[13px] font-semibold',
          tone === 'wait' && 'bg-warning-surface text-warning',
          tone === 'bad' && 'bg-destructive/10 text-destructive',
        )}
      >
        <Icon className={cn('size-3.5', spin && 'animate-spin')} aria-hidden />
        {label}
      </span>
      <h2 className="text-2xl leading-tight tracking-[-0.03em]">{title}</h2>
      <p>{children}</p>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-col gap-2">{actions}</div>
    </section>
  );
}

/**
 * The order beside the payment; folded away on phones.
 *
 * @param props - The order, and whether it can still be cancelled.
 * @returns The summary.
 */
function Summary({ order, cancellable }: { order: Order; cancellable: boolean }) {
  const queryClient = useQueryClient();
  const { shippingAddress: to } = order;

  /**
   * Cancels the order, which releases its items.
   *
   * @returns Resolves once it is cancelled; rejects after showing what went wrong.
   */
  async function cancel(): Promise<void> {
    try {
      const updated = await api<Order>('POST', `/orders/${order.id}/cancel`, {});
      queryClient.setQueryData(queryKeys.order(order.id), updated);
    } catch (error) {
      toastError('Couldn’t cancel the order', error);
      throw error;
    }
  }

  const content = (
    <>
      <LineItems items={order.items} />
      <div className="py-5">
        <Totals
          itemCount={order.itemCount}
          subtotal={order.subtotal}
          shipping={order.shipping}
          total={order.total}
        />
      </div>
      <div className="flex flex-col gap-1 border-t pt-5 text-sm">
        <h3 className="font-semibold">Deliver to</h3>
        <p className="leading-normal break-words text-muted-foreground">
          {[to.recipientName, to.line1, to.line2, to.city].filter(Boolean).join(', ')}, {to.state}{' '}
          {to.postalCode}
        </p>
      </div>
    </>
  );
  return (
    <aside className="flex flex-col gap-3 lg:rounded-md lg:border lg:p-6">
      <details className="group border-y lg:hidden">
        <summary className="flex min-h-16 list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
          Order summary · {count(order.itemCount, 'item')}
          <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="pb-5">{content}</div>
      </details>
      <div className="hidden lg:block">
        <h2 className="text-xl leading-tight tracking-[-0.02em]">Order summary</h2>
        {content}
      </div>
      {cancellable && (
        <ConfirmDialog
          trigger={
            <button
              type="button"
              className="min-h-11 w-fit text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Cancel this order
            </button>
          }
          title="Cancel this order?"
          description="Your items are released for others to buy. This can’t be undone."
          cancelLabel="Keep order"
          confirmLabel="Cancel order"
          busyLabel="Cancelling…"
          onConfirm={cancel}
        />
      )}
    </aside>
  );
}

/**
 * The payment page. Razorpay's window takes the payment, but only the order's status, which
 * the API changes after Razorpay confirms it, counts as paid. The page keeps checking it.
 *
 * @param props - The order's id.
 * @returns The page's content.
 */
export function PaymentView({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { data: user } = useUser();
  const [phase, setPhase] = useState<Phase>('ready');
  const { data: order, error, refetch } = useOrder(orderId, phase === 'confirming' ? 2000 : 5000);
  const secondsLeft = useSecondsLeft(order?.expiresAt ?? null);
  const status = order?.status;
  const lapsed = status === 'EXPIRED' || status === 'CANCELLED';
  const { data: payment } = useOrderPayment(orderId, lapsed);

  const paid = status === 'PAID' || status === 'FULFILLED';
  useEffect(() => {
    if (paid) router.replace(`/orders/${orderId}/confirmed`);
  }, [paid, router, orderId]);

  useEffect(() => {
    if (phase !== 'confirming') return;
    const timer = setTimeout(() => setPhase('slow'), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (error && !order) {
    const missing = error instanceof ApiError && error.status < 500 && error.status > 0;
    return (
      <EmptyState
        icon={CircleAlert}
        title={missing ? 'We can’t find that order' : 'Your order didn’t load'}
        action={
          missing ? (
            <Button asChild>
              <Link href="/account/orders">See your orders</Link>
            </Button>
          ) : (
            <Button onClick={() => void refetch()}>Try again</Button>
          )
        }
      />
    );
  }
  if (!order || paid) {
    return (
      <div role="status" className="flex flex-col gap-6">
        <span className="sr-only">Loading your order</span>
        <Skeleton className="h-14 w-80 max-w-full" />
        <Skeleton className="h-14 w-60" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  /**
   * Registers the payment and opens Razorpay's window.
   *
   * @param current - The order to pay.
   * @returns Resolves once the window is closed; the page then shows what comes next.
   */
  async function pay(current: Order): Promise<void> {
    setPhase('opening');
    try {
      const session = await api<PaymentSession>('POST', `/orders/${orderId}/payment`);
      const outcome = await openPaymentWindow(session, current, user?.email);
      setPhase(outcome === 'submitted' ? 'confirming' : outcome);
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'CONFLICT') {
        // It was paid, cancelled or expired meanwhile; its status says which.
        setPhase('ready');
        await refetch();
        return;
      }
      setPhase('unavailable');
    }
  }

  const total = price(order.total);
  const payButton = (label: ReactNode, outline = false) => (
    <Button
      size="lg"
      variant={outline ? 'outline' : 'primary'}
      loading={phase === 'opening' && 'Opening payment…'}
      onClick={() => void pay(order)}
    >
      {label}
    </Button>
  );
  const viewOrder = (
    <Button asChild variant="outline">
      <Link href={`/account/orders/${orderId}`}>View order</Link>
    </Button>
  );
  const keepShopping = (
    <Button asChild>
      <Link href="/search">Continue shopping</Link>
    </Button>
  );

  // Someone who has paid must not be told that the time ran out.
  const waiting = phase === 'confirming' || phase === 'slow';
  const expired = status === 'EXPIRED' || (secondsLeft === 0 && !waiting);
  let body: ReactNode;
  if (payment && payment.status !== 'CREATED') {
    body = (
      <State
        icon={RotateCcw}
        label={payment.status === 'REFUNDED' ? 'Refunded' : 'Will be refunded'}
        title="Your payment arrived too late"
        hint="You don’t need to do anything."
        actions={viewOrder}
      >
        The order had already {status === 'EXPIRED' ? 'expired' : 'been cancelled'} when your
        payment came through, so {payment.status === 'REFUNDED' ? 'we refunded' : 'we’ll refund'}{' '}
        the full {price(payment.amount)} through Razorpay.
      </State>
    );
  } else if (status === 'CANCELLED') {
    body = (
      <State
        icon={CircleAlert}
        label="Cancelled"
        title="This order is cancelled"
        actions={keepShopping}
      >
        Its items were released. Nothing was charged.
      </State>
    );
  } else if (expired) {
    body = (
      <State icon={Clock} label="Expired" title="This order has expired" actions={keepShopping}>
        The time to pay ran out, so the items were released. Nothing was charged.
      </State>
    );
  } else if (phase === 'confirming') {
    body = (
      <State
        icon={LoaderCircle}
        spin
        label="Working"
        title="Confirming your payment"
        hint="You can leave this page; the order updates on its own."
        actions={viewOrder}
      >
        Razorpay is telling us about your payment. This usually takes a few seconds.
      </State>
    );
  } else if (phase === 'slow') {
    body = (
      <State
        tone="wait"
        icon={Clock}
        label="Still confirming"
        title="This is taking longer than usual"
        hint="We’ll keep checking. If it’s paid, the order turns Paid without you doing anything."
        actions={
          <>
            <Button onClick={() => void refetch()}>
              <RotateCcw className="size-4" aria-hidden />
              Check again
            </Button>
            {viewOrder}
          </>
        }
      >
        Your payment may still be on its way. Don’t pay again.
      </State>
    );
  } else if (phase === 'closed') {
    body = (
      <State
        icon={Clock}
        label="Not paid"
        title="You closed the payment window"
        actions={payButton(`Pay ${total}`)}
      >
        Nothing was charged.
        {secondsLeft !== null && (
          <>
            {' '}
            Your items are held for{' '}
            <strong>
              <Countdown seconds={secondsLeft} />
            </strong>{' '}
            more.
          </>
        )}
      </State>
    );
  } else if (phase === 'failed') {
    body = (
      <State
        tone="bad"
        icon={CircleAlert}
        label="Payment failed"
        title="Your payment didn’t go through"
        hint="Try again, or use another way to pay in Razorpay’s window."
        actions={payButton('Try again')}
      >
        Razorpay declined it. Nothing was charged.
      </State>
    );
  } else if (phase === 'unavailable') {
    body = (
      <State
        tone="bad"
        icon={CircleAlert}
        label="Unavailable"
        title="Payments are unavailable right now"
        hint="Try again in a few minutes."
        actions={payButton('Try again', true)}
      >
        We can’t open the payment window. Your order is saved
        {order.expiresAt && ` and your items are held until ${time(order.expiresAt)}`}.
      </State>
    );
  } else {
    body = (
      <>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Amount to pay</span>
          <span className="num text-[38px] leading-none font-extrabold tracking-[-0.04em] lg:text-5xl">
            {total}
          </span>
        </div>
        {secondsLeft !== null && order.expiresAt && (
          <div className="flex items-center gap-5 rounded-md bg-secondary px-5 py-4">
            <Clock className="size-6 shrink-0" aria-hidden />
            <div>
              <p className="text-lg leading-tight font-semibold">
                <Countdown seconds={secondsLeft} /> left to pay
              </p>
              <p className="num text-sm text-muted-foreground">
                Your items are held until {time(order.expiresAt)}. After that the order expires.
              </p>
            </div>
          </div>
        )}
        {payButton(
          <>
            <Lock className="size-4" aria-hidden />
            Pay {total}
          </>,
        )}
        <p className="text-center text-sm leading-normal text-balance text-muted-foreground">
          Opens Razorpay’s payment window. Your payment details are entered there, never on
          Cartizen.
        </p>
      </>
    );
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_384px] lg:gap-20 xl:gap-39">
      <div className="flex flex-col gap-6 lg:gap-7">
        <div className="flex flex-col gap-2">
          <p className="tok text-sm font-medium text-muted-foreground">Order {order.orderNumber}</p>
          <h1 className="text-h1 xl:text-[56px]">Pay for your order</h1>
        </div>
        {body}
      </div>
      <Summary
        order={order}
        cancellable={status === 'PENDING_PAYMENT' && !expired && !waiting && phase !== 'opening'}
      />
    </div>
  );
}
