import { OrderListQuerySchema } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { OrdersView } from '@/components/account/orders-view';

export const metadata: Metadata = { title: 'Orders' };

/**
 * The user's order history. The filter and page live in the address.
 *
 * @param props - The query.
 * @returns The page.
 */
export default async function OrdersPage({ searchParams }: PageProps<'/account/orders'>) {
  const { status, page } = await searchParams;
  const query = OrderListQuerySchema.safeParse({ status, page });
  return query.success ? (
    <OrdersView status={query.data.status} page={query.data.page} />
  ) : (
    <OrdersView status={undefined} page={1} />
  );
}
