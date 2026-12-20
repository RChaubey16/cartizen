import type { Metadata } from 'next';
import { CheckoutFrame } from '@/components/shell/checkout-frame';
import { CheckoutView } from '@/components/order/checkout-view';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

/**
 * The checkout page.
 *
 * @returns The page.
 */
export default function CheckoutPage() {
  return (
    <CheckoutFrame label="Checkout">
      <div className="page max-w-[1344px] pt-6 pb-28 lg:pt-12 lg:pb-0">
        <CheckoutView />
      </div>
    </CheckoutFrame>
  );
}
