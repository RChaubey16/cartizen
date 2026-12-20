import { AdminOrderListQuerySchema } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { AdminOrdersView } from '@/components/admin/orders-view';

export const metadata: Metadata = { title: 'Orders' };

/**
 * All orders, with the filters in the address. Filters that make no sense are ignored.
 *
 * @param props - The query.
 * @returns The page.
 */
export default async function AdminOrdersPage({ searchParams }: PageProps<'/admin/orders'>) {
  const query = AdminOrderListQuerySchema.safeParse(await searchParams);
  return <AdminOrdersView query={query.data ?? AdminOrderListQuerySchema.parse({})} />;
}
