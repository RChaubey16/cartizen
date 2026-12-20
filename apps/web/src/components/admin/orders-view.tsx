'use client';

import {
  type AdminOrderListQuery,
  type AdminOrderSummary,
  OrderStatusSchema,
} from '@cartizen/contracts';
import { Package } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { Pagination } from '@/components/ui/pagination';
import { orderStatusLabel, StatusBadge } from '@/components/ui/status-badge';
import { ROWS_PER_PAGE, useAdminOrders } from '@/lib/api/admin';
import { dateTime, price } from '@/lib/format';
import { useQueryState } from '@/lib/use-query-state';
import { AdminPage, type Column, DataTable, LINK, SearchField } from './parts';

const COLUMNS: Column<AdminOrderSummary>[] = [
  {
    header: 'Order',
    cell: (order) => (
      <Link href={`/admin/orders/${order.id}`} className={`tok whitespace-nowrap ${LINK}`}>
        {order.orderNumber}
      </Link>
    ),
  },
  {
    header: 'Customer',
    cell: ({ customer }) => (
      <span className="flex flex-col">
        {customer.name}
        <span className="break-all text-muted-foreground">{customer.email}</span>
      </span>
    ),
  },
  {
    header: 'Date',
    cell: (order) => <span className="whitespace-nowrap">{dateTime(order.placedAt)}</span>,
  },
  { header: 'Items', right: true, wide: true, cell: (order) => order.itemCount },
  { header: 'Total', right: true, cell: (order) => price(order.total) },
  { header: 'Status', cell: (order) => <StatusBadge order={order.status} /> },
];

/**
 * The orders table with its filters.
 *
 * @param props - The filters from the address.
 * @returns The page.
 */
export function AdminOrdersView({ query: { q, status, page } }: { query: AdminOrderListQuery }) {
  const { href, set } = useQueryState();
  const { data, error, refetch, isPlaceholderData } = useAdminOrders({
    q,
    status,
    page,
    pageSize: ROWS_PER_PAGE,
  });
  return (
    <AdminPage title="Orders">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            label="Search by order number or email"
            value={q ?? ''}
            onSearch={(text) => set({ q: text })}
          />
          <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
            {[undefined, ...OrderStatusSchema.options].map((option) => (
              <Link
                key={option ?? 'all'}
                href={href({ status: option })}
                replace
                aria-current={option === status ? 'true' : undefined}
                className="flex min-h-11 items-center rounded-full bg-secondary px-3.5 font-medium hover:bg-accent aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground lg:min-h-8"
              >
                {option ? orderStatusLabel(option) : 'All'}
              </Link>
            ))}
          </nav>
        </div>
        {!data ? (
          <LoadState what="The orders" error={error} onRetry={refetch} rows="h-12" />
        ) : data.items.length > 0 ? (
          <div>
            <DataTable
              caption="Orders"
              columns={COLUMNS}
              rows={data.items}
              busy={isPlaceholderData}
            />
            <Pagination
              page={page}
              pageSize={ROWS_PER_PAGE}
              total={data.total}
              href={(target) => href({ page: String(target) })}
            />
          </div>
        ) : (
          <EmptyState
            icon={Package}
            title={q || status ? 'No orders match' : 'No orders yet'}
            action={
              (q || status) && (
                <Button asChild size="sm">
                  <Link href="/admin/orders">Clear filters</Link>
                </Button>
              )
            }
          />
        )}
      </div>
    </AdminPage>
  );
}
