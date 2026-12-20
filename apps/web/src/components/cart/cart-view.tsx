'use client';

import { CircleAlert, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Totals } from '@/components/order/totals';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { Skeleton } from '@/components/ui/skeleton';
import { useCart, useUser } from '@/lib/api/queries';
import { count } from '@/lib/format';
import { CartLine } from './cart-line';
import { EmptyCart } from './empty-cart';

/**
 * The cart page: lines, what needs attention, totals and the way to checkout.
 *
 * @returns The page's content.
 */
export function CartView() {
  const { data: cart, error, refetch } = useCart();
  const { data: user } = useUser();
  if (error && !cart) {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Your cart didn’t load"
        action={<Button onClick={() => void refetch()}>Try again</Button>}
      >
        Nothing in it is lost.
      </EmptyState>
    );
  }
  if (!cart) {
    return (
      <div role="status" className="flex flex-col gap-5">
        <span className="sr-only">Loading your cart</span>
        <Skeleton className="h-12 w-40" />
        <Skeleton className="h-30" />
        <Skeleton className="h-30" />
      </div>
    );
  }
  if (cart.items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-h1 xl:text-[56px]">Cart</h1>
        <EmptyCart />
      </div>
    );
  }
  const units = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const issues = cart.items.filter((item) => item.issue).length;
  const checkout = cart.checkoutReady ? (
    <Button asChild size="lg" className="w-full">
      <Link href="/checkout">Checkout</Link>
    </Button>
  ) : (
    <Button size="lg" className="w-full" disabled>
      Checkout
    </Button>
  );

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_384px] lg:gap-12">
      <div className="flex flex-col gap-4">
        <h1 className="flex items-baseline gap-3 text-h1 xl:text-[56px]">
          Cart
          <span className="num text-base font-normal tracking-normal text-muted-foreground xl:text-lg">
            {count(units, 'item')}
          </span>
        </h1>
        {issues > 0 && (
          <Notice kind="warning">
            <strong className="font-semibold">
              {count(issues, 'item needs', 'items need')} your attention.
            </strong>{' '}
            {issues === 1 ? 'It isn’t' : 'They aren’t'} counted in the subtotal, and you can check
            out once {issues === 1 ? 'it’s' : 'they’re'} fixed.
          </Notice>
        )}
        <ul>
          {cart.items.map((item) => (
            <CartLine key={item.id} item={item} />
          ))}
        </ul>
        <Link
          href="/search"
          className="hidden w-fit py-2 font-medium underline underline-offset-4 lg:block"
        >
          Continue shopping
        </Link>
      </div>
      <section aria-labelledby="summary" className="flex flex-col gap-4 lg:sticky lg:top-6">
        <h2
          id="summary"
          className="sr-only text-2xl tracking-[-0.03em] lg:not-sr-only lg:leading-tight"
        >
          Summary
        </h2>
        {cart.subtotal && (
          <Totals itemCount={cart.itemCount} subtotal={cart.subtotal} total={cart.subtotal} />
        )}
        {/* On phones the button stays in reach at the bottom of the screen. */}
        <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-bar md:px-8 lg:static lg:p-0 lg:shadow-none">
          {issues > 0 && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-warning">
              <TriangleAlert className="size-4" aria-hidden />
              Fix {count(issues, 'item')} to check out
            </p>
          )}
          {checkout}
        </div>
        {user === null && (
          <p className="text-sm text-muted-foreground">
            You’ll sign in or create an account at checkout. Your cart is kept.
          </p>
        )}
      </section>
    </div>
  );
}
