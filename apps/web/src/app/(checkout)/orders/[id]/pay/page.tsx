import type { Metadata } from 'next';
import { CheckoutFrame } from '@/components/shell/checkout-frame';
import { PaymentView } from '@/components/order/payment-view';

export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

/**
 * The payment page of an order.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function PaymentPage({ params }: PageProps<'/orders/[id]/pay'>) {
  return (
    <CheckoutFrame label="Payment">
      <div className="page max-w-[1128px] pt-6 lg:pt-16">
        <PaymentView orderId={(await params).id} />
      </div>
    </CheckoutFrame>
  );
}
