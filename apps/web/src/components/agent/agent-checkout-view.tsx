'use client';

import type { AgentCheckout, Order } from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Laptop, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { addressInUse, AddressPicker } from '@/components/address/address-picker';
import { Countdown, useSecondsLeft } from '@/components/order/countdown';
import { LineItems } from '@/components/order/line-items';
import { Totals } from '@/components/order/totals';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { StatusBadge } from '@/components/ui/status-badge';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import {
  queryKeys,
  useAccessTokens,
  useAddresses,
  useAgentCheckout,
  useAgentCheckouts,
  useOrder,
} from '@/lib/api/queries';
import { cn } from '@/lib/cn';
import { count, dateTime, price, time } from '@/lib/format';

/**
 * Explains why a checkout can't be confirmed, with one way forward.
 *
 * @param props - The badge, the title, the explanation and the next step.
 * @returns The card.
 */
function Settled({
  badge,
  title,
  children,
  action,
  warning = false,
}: {
  badge: ReactNode;
  title: string;
  children: ReactNode;
  action: ReactNode;
  warning?: boolean;
}) {
  return (
    <section
      role="status"
      className={cn(
        'flex max-w-[560px] flex-col items-start gap-4 rounded-md border p-6',
        warning && 'border-warning bg-warning-surface',
      )}
    >
      {badge}
      <h2 className="text-h3 leading-tight tracking-[-0.03em]">{title}</h2>
      <div className="flex flex-col gap-3 leading-normal">{children}</div>
      <div className="mt-2">{action}</div>
    </section>
  );
}

/**
 * A button that is a link.
 *
 * @param props - Where it goes, its text, and whether it is the main way forward.
 * @returns The link.
 */
function GoTo({
  href,
  primary = false,
  children,
}: {
  href: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Button asChild variant={primary ? 'primary' : 'outline'}>
      <Link href={href}>{children}</Link>
    </Button>
  );
}

/**
 * Tells that a checkout became an order.
 *
 * @param props - The order's id.
 * @returns The card.
 */
function Confirmed({ orderId }: { orderId: string }) {
  const { data: order } = useOrder(orderId);
  return (
    <Settled
      badge={<StatusBadge agentCheckout="CONFIRMED" />}
      title="You confirmed this checkout"
      action={
        <GoTo href={`/account/orders/${orderId}`} primary>
          View order
        </GoTo>
      }
    >
      {order && (
        <p>
          It’s now order <strong className="tok font-semibold">{order.orderNumber}</strong>,
          confirmed at {time(order.placedAt)}.
        </p>
      )}
      {order?.status === 'PENDING_PAYMENT' && (
        <p className="text-sm text-muted-foreground">
          You haven’t paid yet. You can do that from the order.
        </p>
      )}
    </Settled>
  );
}

/**
 * Tells that a newer checkout replaced this one.
 *
 * @param props - The replaced checkout.
 * @returns The card.
 */
function Superseded({ checkout }: { checkout: AgentCheckout }) {
  const { data } = useAgentCheckouts();
  const newer = data?.items.find(({ status }) => status === 'PENDING');
  return (
    <Settled
      badge={<StatusBadge agentCheckout="SUPERSEDED" />}
      title="There’s a newer checkout"
      action={
        newer ? (
          <GoTo href={`/agent-checkouts/${newer.id}`} primary>
            Open the newer one
          </GoTo>
        ) : (
          <GoTo href="/account/agent-checkouts">Agent checkouts</GoTo>
        )
      }
    >
      <p>
        <strong className="font-semibold">{(newer ?? checkout).agent.name}</strong> prepared a newer
        one{newer && ` at ${time(newer.createdAt)}`}. Only the newest can be confirmed.
      </p>
    </Settled>
  );
}

/**
 * Who prepared the checkout, when, and how long it stays open.
 *
 * @param props - The checkout and the seconds left.
 * @returns The three facts.
 */
function Facts({ checkout, secondsLeft }: { checkout: AgentCheckout; secondsLeft: number }) {
  const { data: tokens } = useAccessTokens();
  const prefix = tokens?.find(({ id }) => id === checkout.agent.tokenId)?.prefix;
  const row =
    'flex items-center justify-between gap-4 py-2.5 lg:flex-col lg:items-start lg:justify-start lg:gap-1 lg:px-6 lg:py-5';
  const value = 'flex min-w-0 items-center gap-2 font-semibold lg:text-lg';
  return (
    <dl className="num divide-y rounded-md bg-secondary px-4 text-[15px] lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0 lg:px-0 [&_dt]:text-sm [&_dt]:text-muted-foreground">
      <div className={row}>
        <dt>Prepared by</dt>
        <dd className={value}>
          <Laptop className="hidden size-5 shrink-0 lg:block" aria-hidden />
          <span className="min-w-0 break-words">{checkout.agent.name}</span>
        </dd>
        {prefix && (
          <dd className="tok hidden text-sm text-muted-foreground lg:block">
            Access token {prefix}…
          </dd>
        )}
      </div>
      <div className={row}>
        <dt>Prepared</dt>
        <dd className={value}>{dateTime(checkout.createdAt)}</dd>
      </div>
      <div className={row}>
        <dt>Valid for</dt>
        <dd className={value}>
          <Clock className="size-4 shrink-0 lg:size-5" aria-hidden />
          <span>
            <Countdown seconds={secondsLeft} /> left
          </span>
        </dd>
        <dd className="hidden text-sm text-muted-foreground lg:block">
          Until {time(checkout.expiresAt)}
        </dd>
      </div>
    </dl>
  );
}

/**
 * A checkout that waits for the user: what it holds, where it goes, confirm or reject.
 *
 * @param props - The checkout, the seconds left, and what to do when it has gone stale.
 * @returns The review.
 */
function Review({
  checkout,
  secondsLeft,
  onStale,
}: {
  checkout: AgentCheckout;
  secondsLeft: number;
  onStale: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: addresses } = useAddresses();
  const [chosen, setChosen] = useState<string>();
  const address = addressInUse(addresses, chosen);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.agentCheckouts });

  const confirm = useMutation({
    mutationFn: (addressId: string) =>
      api<Order>('POST', `/me/agent-checkouts/${checkout.id}/confirm`, { addressId }),
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.order(order.id), order);
      router.replace(`/orders/${order.id}/pay`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'CONFLICT') {
        // Either it was settled meanwhile, which the refresh shows, or the cart has changed.
        onStale();
        void refresh();
        return;
      }
      toastError('Your order wasn’t placed', error);
    },
  });
  const reject = useMutation({
    mutationFn: () => api<AgentCheckout>('POST', `/me/agent-checkouts/${checkout.id}/reject`),
    onSuccess: refresh,
    onError: (error) => {
      void refresh();
      toastError('Couldn’t reject the checkout', error);
    },
  });
  const leaving = confirm.isPending || confirm.isSuccess;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <Facts checkout={checkout} secondsLeft={secondsLeft} />
      <Notice kind="info">
        <strong className="font-semibold">Nothing has been ordered yet.</strong> When you confirm,
        we place the order and take you to payment. The agent can’t place orders and never sees your
        address.
      </Notice>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_384px] lg:gap-20 xl:gap-39">
        <div className="flex flex-col gap-10 lg:gap-12">
          <section>
            <h2 className="text-xl leading-tight tracking-[-0.025em] lg:text-2xl">
              Items{' '}
              <span className="num font-normal text-muted-foreground">· {checkout.itemCount}</span>
            </h2>
            <LineItems items={checkout.items} />
          </section>
          <section className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-xl leading-tight tracking-[-0.025em] lg:text-2xl">Deliver to</h2>
              <span className="text-sm text-muted-foreground">Only you can see this</span>
            </div>
            <AddressPicker value={chosen} onChange={setChosen} />
          </section>
        </div>
        <section className="flex flex-col gap-4 lg:sticky lg:top-6 lg:rounded-md lg:border lg:p-6">
          <h2 className="text-xl leading-tight tracking-[-0.025em] lg:text-2xl">Summary</h2>
          <Totals itemCount={checkout.itemCount} subtotal={checkout.total} total={checkout.total} />
          <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-bar md:px-8 lg:static lg:gap-3 lg:p-0 lg:shadow-none">
            <p className="flex justify-between text-[15px] lg:hidden">
              <span className="truncate text-muted-foreground">
                Total{address && ` · to ${address.label ?? address.city}`}
              </span>
              <span className="num font-bold">{price(checkout.total)}</span>
            </p>
            <div className="flex flex-row-reverse gap-2 lg:flex-col lg:gap-3">
              <Button
                size="lg"
                className="flex-1 lg:flex-none"
                disabled={!address}
                loading={leaving && 'Placing order…'}
                onClick={() => address && confirm.mutate(address.id)}
              >
                Confirm order
              </Button>
              <ConfirmDialog
                trigger={
                  <Button size="lg" variant="outline" disabled={leaving}>
                    Reject
                  </Button>
                }
                title="Reject this checkout?"
                description={`Nothing is ordered. ${count(checkout.itemCount, 'item')} stay in your cart.`}
                cancelLabel="Keep reviewing"
                confirmLabel="Reject checkout"
                busyLabel="Rejecting…"
                onConfirm={() => reject.mutateAsync()}
              />
            </div>
          </div>
          <p className="text-sm leading-normal text-muted-foreground">
            {address ? (
              <>
                Delivering to{' '}
                <strong className="font-semibold">{address.label ?? address.city}</strong>.{' '}
              </>
            ) : (
              'Add a delivery address to confirm. '
            )}
            After you confirm, you pay on the next step. If you reject, nothing is ordered.
          </p>
        </section>
      </div>
    </div>
  );
}

/**
 * The page where the user decides about a checkout that an agent prepared. Only the user's
 * own session can confirm; the agent can't.
 *
 * @param props - The checkout's id.
 * @returns The page's content.
 */
export function AgentCheckoutView({ checkoutId }: { checkoutId: string }) {
  const { data: checkout, error, refetch } = useAgentCheckout(checkoutId);
  const [stale, setStale] = useState(false);
  const waiting = checkout?.status === 'PENDING';
  const secondsLeft = useSecondsLeft(waiting ? checkout.expiresAt : null);

  let body: ReactNode;
  if (!checkout) {
    body = (
      <LoadState
        what="This checkout"
        error={error}
        onRetry={refetch}
        back={
          <GoTo href="/account/agent-checkouts" primary>
            Agent checkouts
          </GoTo>
        }
      />
    );
  } else if (checkout.orderId) {
    body = <Confirmed orderId={checkout.orderId} />;
  } else if (checkout.status === 'SUPERSEDED') {
    body = <Superseded checkout={checkout} />;
  } else if (checkout.status === 'REJECTED') {
    body = (
      <Settled
        badge={<StatusBadge agentCheckout="REJECTED" />}
        title="You rejected this checkout"
        action={<GoTo href="/account/agent-checkouts">Agent checkouts</GoTo>}
      >
        <p>Nothing was ordered.</p>
        <p className="text-sm text-muted-foreground">
          Your agent can prepare a new one whenever you ask.
        </p>
      </Settled>
    );
  } else if (!waiting || secondsLeft === 0) {
    body = (
      <Settled
        badge={<StatusBadge agentCheckout="EXPIRED" />}
        title="This checkout has expired"
        action={<GoTo href="/cart">Go to cart</GoTo>}
      >
        <p>
          Agent checkouts stay open for one hour. This one closed at {time(checkout.expiresAt)}.
        </p>
        <p className="text-sm text-muted-foreground">Ask your agent to prepare it again.</p>
      </Settled>
    );
  } else if (stale) {
    body = (
      <Settled
        warning
        badge={
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-warning">
            <TriangleAlert className="size-3.5" aria-hidden />
            Can’t be confirmed
          </span>
        }
        title="Something changed since it was prepared"
        action={
          <GoTo href="/cart" primary>
            Review cart
          </GoTo>
        }
      >
        <p>Nothing was ordered. One of these happened:</p>
        <ul className="list-disc pl-5">
          <li>Your cart was edited</li>
          <li>A price changed</li>
          <li>An item ran low or sold out</li>
        </ul>
        <p className="text-sm">Check your cart, then ask your agent to prepare a new checkout.</p>
      </Settled>
    );
  } else {
    body = (
      <Review checkout={checkout} secondsLeft={secondsLeft ?? 0} onStale={() => setStale(true)} />
    );
  }
  return (
    <div className="flex flex-col gap-5 pb-40 lg:gap-8 lg:pb-0">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-muted-foreground">Agent checkout</p>
        <h1 className="text-h1 xl:text-[56px]">Review what your agent prepared</h1>
      </div>
      {body}
    </div>
  );
}
