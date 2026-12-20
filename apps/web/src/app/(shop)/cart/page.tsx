import type { Metadata } from 'next';
import { CartView } from '@/components/cart/cart-view';

export const metadata: Metadata = { title: 'Cart', robots: { index: false } };

/**
 * The cart page.
 *
 * @returns The page.
 */
export default function CartPage() {
  return (
    <div className="page max-w-[1344px] pt-4 pb-24 lg:pt-12 lg:pb-0">
      <CartView />
    </div>
  );
}
