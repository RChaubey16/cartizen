'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Overlay } from '@/components/ui/overlay';
import { useCart } from '@/lib/api/queries';
import { setCartDrawer, useCartDrawer } from '@/lib/cart-drawer';
import { optionText, price } from '@/lib/format';
import { CartLine } from './cart-line';
import { EmptyCart } from './empty-cart';

/**
 * The cart beside the page, on desktop. Phones have the cart page instead.
 *
 * @returns The drawer.
 */
export function CartDrawer() {
  const { open, added } = useCartDrawer();
  const { data: cart } = useCart();
  const items = cart?.items ?? [];
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const addedItem = items.find((item) => item.variantId === added);
  // The newest line first, so it is in view.
  const ordered = addedItem ? [addedItem, ...items.filter((item) => item !== addedItem)] : items;
  const close = () => setCartDrawer(false);

  return (
    <Overlay
      side="right"
      className="max-w-[480px]"
      title={
        <span className="text-2xl font-extrabold tracking-[-0.035em]">
          Cart{' '}
          {units > 0 && (
            <span className="num font-medium text-muted-foreground">
              <span aria-hidden>· </span>
              {units}
            </span>
          )}
        </span>
      }
      open={open}
      onOpenChange={(next) => setCartDrawer(next)}
      {...(items.length > 0
        ? {
            footer: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-between text-lg font-bold">
                  <span>Subtotal</span>
                  <span className="num">{cart?.subtotal && price(cart.subtotal)}</span>
                </div>
                {cart?.checkoutReady ? (
                  <>
                    <p className="text-sm text-muted-foreground">Shipping is free.</p>
                    <Button asChild size="lg">
                      <Link href="/checkout" onClick={close}>
                        Checkout
                      </Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-warning">
                      Some items need your attention before you can check out.
                    </p>
                    <Button size="lg" disabled>
                      Checkout
                    </Button>
                  </>
                )}
                <Button asChild variant="outline">
                  <Link href="/cart" onClick={close}>
                    View cart
                  </Link>
                </Button>
              </div>
            ),
          }
        : {})}
    >
      {items.length === 0 ? (
        <EmptyCart onNavigate={close} />
      ) : (
        <>
          {addedItem && (
            <p
              role="status"
              className="flex items-center gap-2 py-2 text-[15px] font-semibold text-success"
            >
              <Check className="size-4 shrink-0" aria-hidden />
              Added {addedItem.productName} · {optionText(addedItem.attributes)}
            </p>
          )}
          <ul>
            {ordered.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                compact
                highlighted={item === addedItem}
                onNavigate={close}
              />
            ))}
          </ul>
        </>
      )}
    </Overlay>
  );
}
