import type { Metadata } from 'next';
import { AdminOrderView } from '@/components/admin/order-view';

export const metadata: Metadata = { title: 'Order' };

/**
 * One order, with what an administrator can do about it.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function AdminOrderPage({ params }: PageProps<'/admin/orders/[id]'>) {
  return <AdminOrderView orderId={(await params).id} />;
}
