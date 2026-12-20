import type { Metadata } from 'next';
import { OrderView } from '@/components/account/order-view';

export const metadata: Metadata = { title: 'Order' };

/**
 * One of the user's orders.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function OrderPage({ params }: PageProps<'/account/orders/[id]'>) {
  return <OrderView orderId={(await params).id} />;
}
