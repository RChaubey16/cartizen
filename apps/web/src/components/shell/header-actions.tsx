'use client';

import { ShoppingBag, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart, useUser } from '@/lib/api/queries';
import { setCartDrawer } from '@/lib/cart-drawer';
import { useIsDesktop } from '@/lib/use-is-desktop';
import { count } from '@/lib/format';

const ICON_LINK =
  'relative flex size-11 items-center justify-center rounded-full hover:bg-secondary lg:size-10';

/**
 * The account and cart icons, with the number of items in the cart.
 *
 * @returns Both links.
 */
export function HeaderActions() {
  const { data: user } = useUser();
  const { data: cart } = useCart();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  // Every unit counts here, also those that need attention.
  const items = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  return (
    <>
      <Link
        href={user ? '/account/orders' : '/sign-in'}
        aria-label={user ? 'Account' : 'Sign in'}
        className={ICON_LINK}
      >
        <User className="size-5" aria-hidden />
      </Link>
      <Link
        href="/cart"
        aria-label={`Cart, ${count(items, 'item')}`}
        className={ICON_LINK}
        onClick={(event) => {
          // Desktop shows the cart beside the page; opening it in a new tab still works.
          if (!isDesktop || pathname === '/cart' || event.metaKey || event.ctrlKey) return;
          event.preventDefault();
          setCartDrawer(true);
        }}
      >
        <ShoppingBag className="size-5" aria-hidden />
        {items > 0 && (
          <span
            aria-hidden
            className="num absolute top-1 right-0.5 h-[18px] min-w-[18px] rounded-full bg-primary px-1 text-center text-[11px] leading-[18px] font-bold text-primary-foreground"
          >
            {items}
          </span>
        )}
      </Link>
    </>
  );
}
