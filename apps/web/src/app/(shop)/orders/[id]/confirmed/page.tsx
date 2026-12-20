import type { Metadata } from 'next';
import { ConfirmedView } from '@/components/order/confirmed-view';

export const metadata: Metadata = { title: 'Order confirmed', robots: { index: false } };

/**
 * The page shown after an order is paid.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function ConfirmedPage({ params }: PageProps<'/orders/[id]/confirmed'>) {
  return (
    <div className="page max-w-[1344px] pt-6 lg:pt-16">
      <ConfirmedView orderId={(await params).id} />
    </div>
  );
}
