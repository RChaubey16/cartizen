'use client';

import type { Cart, CartItem, Order } from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useRef, useState } from 'react';
import { addressInUse, AddressPicker } from '@/components/address/address-picker';
import { EmptyCart } from '@/components/cart/empty-cart';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { queryKeys, useAddresses, useCart, useUser } from '@/lib/api/queries';
import { price } from '@/lib/format';
import { LineItems } from './line-items';
import { Totals } from './totals';

/**
 * A numbered step of the checkout.
 *
 * @param props - The number, the title, an optional aside and the content.
 * @returns The section.
 */
function Step({
  number,
  title,
  aside,
  children,
}: {
  number: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="flex items-baseline gap-3 text-xl leading-tight font-bold tracking-[-0.025em] lg:text-2xl">
          <span aria-hidden className="num text-sm tracking-normal text-muted-foreground">
            {number}
          </span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * Finds lines whose price differs from what the customer saw.
 *
 * @param before - The cart as it was shown.
 * @param after - The cart now.
 * @returns The changed lines with their old price.
 */
function changedPrices(before: Cart, after: Cart): { item: CartItem; was: CartItem }[] {
  return after.items.flatMap((item) => {
    const was = before.items.find((line) => line.variantId === item.variantId);
    return was && was.unitPrice.amount !== item.unitPrice.amount ? [{ item, was }] : [];
  });
}

/**
 * The checkout: choose an address, look over the items, place the order.
 *
 * @returns The page's content.
 */
export function CheckoutView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: cart, error: cartError, refetch } = useCart();
  const { data: user } = useUser();
  const { data: addresses } = useAddresses();
  const [chosen, setChosen] = useState<string>();
  const [changes, setChanges] = useState<{ item: CartItem; was: CartItem }[]>([]);
  // The same attempt keeps its key, so pressing twice or retrying can't order twice.
  const attempt = useRef({ body: '', key: '' });
  const address = addressInUse(addresses, chosen);

  const placeOrder = useMutation({
    mutationFn: ({ cart: shown, addressId }: { cart: Cart; addressId: string }) => {
      const request = { addressId, expectedTotalMinor: shown.subtotal?.amount };
      const body = JSON.stringify([request, shown.items.map((item) => [item.id, item.quantity])]);
      if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
      return api<Order>('POST', '/checkout', request, { 'idempotency-key': attempt.current.key });
    },
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.order(order.id), order);
      router.replace(`/orders/${order.id}/pay`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
    },
    onError: async (error, { cart: shown }) => {
      if (!(error instanceof ApiError) || error.code !== 'CONFLICT') return;
      const { data: current } = await refetch();
      setChanges(current ? changedPrices(shown, current) : []);
    },
  });

  if (cartError && !cart) {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Checkout didn’t load"
        action={<Button onClick={() => void refetch()}>Try again</Button>}
      >
        Nothing has been ordered.
      </EmptyState>
    );
  }
  if (!cart) {
    return (
      <div role="status" className="flex flex-col gap-6">
        <span className="sr-only">Loading checkout</span>
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-60" />
      </div>
    );
  }
  const leaving = placeOrder.isSuccess;
  if (cart.items.length === 0 && !leaving) return <EmptyCart />;

  const { subtotal } = cart;
  const priceChanged = changes.length > 0;
  const placeButton = (
    <Button
      size="lg"
      className="w-full"
      disabled={!address || !cart.checkoutReady}
      loading={(placeOrder.isPending || leaving) && 'Placing order…'}
      onClick={() => {
        if (!address) return;
        setChanges([]);
        placeOrder.mutate({ cart, addressId: address.id });
      }}
    >
      {priceChanged && subtotal ? `Place order at ${price(subtotal)}` : 'Place order'}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6 lg:gap-9">
      <h1 className="text-h1 xl:text-[56px]">Checkout</h1>
      {priceChanged && subtotal ? (
        <Notice kind="warning">
          <strong className="font-semibold">
            {changes.length === 1 ? 'A price' : 'Some prices'} changed while you were checking out.
          </strong>{' '}
          {changes
            .map(({ item }) => `${item.productName} is now ${price(item.unitPrice)} each`)
            .join(', ')}
          , so your total is <strong className="num font-semibold">{price(subtotal)}</strong>. Check
          it, then place the order again.
        </Notice>
      ) : !cart.checkoutReady && cart.items.length > 0 ? (
        <Notice kind="warning">
          <strong className="font-semibold">Some items can’t be ordered right now.</strong>{' '}
          <Link href="/cart" className="underline underline-offset-4">
            Fix them in your cart
          </Link>
          , then come back.
        </Notice>
      ) : (
        placeOrder.error && (
          <Notice kind="error">
            <strong className="font-semibold">Your order wasn’t placed.</strong>{' '}
            {placeOrder.error.message}
          </Notice>
        )
      )}
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_384px] lg:gap-20 xl:gap-39">
        <div className="flex flex-col gap-10 lg:gap-12">
          <Step
            number="01"
            title="Delivery address"
            aside={
              user && (
                <span className="hidden truncate text-sm text-muted-foreground lg:block">
                  Signed in as {user.email}
                </span>
              )
            }
          >
            <AddressPicker value={chosen} onChange={setChosen} />
          </Step>
          <Step
            number="02"
            title="Items"
            aside={
              <Link href="/cart" className="font-medium underline underline-offset-4">
                Edit cart
              </Link>
            }
          >
            <LineItems
              items={cart.items.map((item) => ({ ...item, imageUrl: item.image?.url ?? null }))}
              note={(line) => {
                const change = changes.find(({ item }) => item.variantId === line.variantId);
                return (
                  change && (
                    <span className="flex items-center gap-1.5 font-semibold text-warning">
                      <TriangleAlert className="size-4" aria-hidden />
                      Was {price(change.was.unitPrice)} each
                    </span>
                  )
                );
              }}
            />
          </Step>
        </div>
        <div className="lg:sticky lg:top-6 lg:rounded-md lg:border lg:p-6">
          <Step number="03" title="Summary">
            {subtotal && <Totals itemCount={cart.itemCount} subtotal={subtotal} total={subtotal} />}
            <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-bar md:px-8 lg:static lg:p-0 lg:shadow-none">
              {subtotal && (
                <p className="flex justify-between text-[15px] lg:hidden">
                  <span className="text-muted-foreground">
                    {priceChanged ? 'New total' : 'Total'}
                  </span>
                  <span className="num font-bold">{price(subtotal)}</span>
                </p>
              )}
              {placeButton}
            </div>
            <p className="text-sm leading-normal text-muted-foreground">
              {address ? '' : 'Add a delivery address to continue. '}
              Next, you pay through Razorpay. We hold your items for about 30 minutes while you pay.
            </p>
          </Step>
        </div>
      </div>
    </div>
  );
}
