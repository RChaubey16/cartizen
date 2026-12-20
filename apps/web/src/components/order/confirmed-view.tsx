'use client';

import { Check, CircleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AddressText } from '@/components/address/address-text';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { useOrder } from '@/lib/api/queries';
import { price } from '@/lib/format';
import { LineItems } from './line-items';
import { Totals } from './totals';

const SECTION_TITLE = 'text-xl leading-tight tracking-[-0.02em]';

/**
 * Thanks the customer for a paid order. An order that isn't paid is sent to where its
 * real state is shown.
 *
 * @param props - The order's id.
 * @returns The page's content.
 */
export function ConfirmedView({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { data: order, error } = useOrder(orderId);
  const status = order?.status;
  const paid = status === 'PAID' || status === 'FULFILLED';

  useEffect(() => {
    if (status && !paid) {
      router.replace(
        status === 'REFUNDED' ? `/account/orders/${orderId}` : `/orders/${orderId}/pay`,
      );
    }
  }, [status, paid, router, orderId]);

  if (error && !order) {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Your order didn’t load"
        action={
          <Button asChild>
            <Link href="/account/orders">See your orders</Link>
          </Button>
        }
      />
    );
  }
  if (!order || !paid) {
    return (
      <div role="status" className="flex flex-col gap-6">
        <span className="sr-only">Loading your order</span>
        <Skeleton className="h-14 w-80 max-w-full" />
        <Skeleton className="h-60" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="flex flex-col items-start gap-5">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-6" strokeWidth={2.5} aria-hidden />
        </span>
        <h1 className="text-h1 xl:text-[64px]">Thanks, your order is in.</h1>
        <p className="max-w-[640px] leading-normal lg:text-lg">
          We’ve received your payment of{' '}
          <strong className="num font-semibold">{price(order.total)}</strong>. Next we’ll pack it
          and send it out.
        </p>
        <CopyField label="Order" value={order.orderNumber} action="Copy order number" wrap />
      </div>
      <div className="grid gap-8 border-t border-foreground pt-6 lg:grid-cols-3">
        <section>
          <h2 className={SECTION_TITLE}>Items</h2>
          <LineItems items={order.items} linked />
        </section>
        <section className="flex flex-col gap-3">
          <h2 className={SECTION_TITLE}>Deliver to</h2>
          <AddressText address={order.shippingAddress} />
        </section>
        <section className="flex flex-col gap-4">
          <h2 className={SECTION_TITLE}>Paid</h2>
          <Totals
            itemCount={order.itemCount}
            subtotal={order.subtotal}
            shipping={order.shipping}
            total={order.total}
          />
          <StatusBadge order={order.status} />
        </section>
      </div>
      <section className="flex flex-col gap-3 rounded-md bg-secondary p-6">
        <h2 className={SECTION_TITLE}>What happens next</h2>
        <ol className="list-inside list-decimal text-[15px] leading-relaxed">
          <li>We prepare your order. Its status shows as Paid.</li>
          <li>When it leaves us, the status changes to Fulfilled.</li>
          <li>You can check it any time under Orders.</li>
        </ol>
      </section>
      <div className="flex flex-col gap-3 md:flex-row">
        <Button asChild>
          <Link href={`/account/orders/${order.id}`}>View order</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/search">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
