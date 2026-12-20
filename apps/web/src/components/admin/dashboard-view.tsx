'use client';

import type { AdminOrderSummary } from '@cartizen/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAdminOrders, useAdminProducts, useAuditLog } from '@/lib/api/admin';
import { auditSummary, auditTitle } from '@/lib/audit';
import { date, price, recent } from '@/lib/format';
import { AdminPage, Card, type Column, DataTable, LINK, Who } from './parts';

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'Asia/Kolkata' });
const ORDER_COLUMNS: Column<AdminOrderSummary>[] = [
  {
    header: 'Order',
    cell: (order) => (
      <Link href={`/admin/orders/${order.id}`} className={`tok whitespace-nowrap ${LINK}`}>
        {order.orderNumber}
      </Link>
    ),
  },
  { header: 'Customer', cell: (order) => order.customer.name },
  { header: 'Total', right: true, cell: (order) => price(order.total) },
  { header: 'Status', cell: (order) => <StatusBadge order={order.status} /> },
];

/**
 * A number that leads to the list behind it.
 *
 * @param props - What is counted, the loaded list, a hint and where it leads.
 * @returns The tile.
 */
function Count({
  label,
  query,
  hint,
  href,
}: {
  label: string;
  query: UseQueryResult<{ total: number }>;
  hint: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-1 rounded-md border p-4 hover:border-foreground lg:p-5"
    >
      <span className="font-medium text-muted-foreground">{label}</span>
      <span className="num text-4xl leading-none font-extrabold tracking-[-0.04em] lg:text-[44px]">
        {query.data?.total.toLocaleString('en-IN') ?? '–'}
      </span>
      <span className="text-[13px] text-muted-foreground">
        {query.error && !query.data ? 'Couldn’t be counted' : `${hint} →`}
      </span>
    </Link>
  );
}

/**
 * The dashboard: four counts, the latest orders and the latest activity.
 *
 * @returns The page.
 */
export function DashboardView() {
  const orders = useAdminOrders({ pageSize: 5 });
  const activity = useAuditLog({ pageSize: 5 });
  const paid = useAdminOrders({ status: 'PAID', pageSize: 1 });
  const unpaid = useAdminOrders({ status: 'PENDING_PAYMENT', pageSize: 1 });
  const drafts = useAdminProducts({ status: 'DRAFT', pageSize: 1 });
  const active = useAdminProducts({ status: 'ACTIVE', pageSize: 1 });
  return (
    <AdminPage
      title="Dashboard"
      meta={`${WEEKDAY.format(new Date())}, ${date(new Date().toISOString())}`}
      action={
        <Button asChild size="sm">
          <Link href="/admin/products/new">
            <Plus className="size-4" aria-hidden />
            New product
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-4 lg:gap-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Count
            label="Orders to fulfil"
            query={paid}
            hint="Paid, not yet fulfilled"
            href="/admin/orders?status=PAID"
          />
          <Count
            label="Awaiting payment"
            query={unpaid}
            hint="Expire after about 30 minutes"
            href="/admin/orders?status=PENDING_PAYMENT"
          />
          <Count
            label="Draft products"
            query={drafts}
            hint="Not visible in the shop"
            href="/admin/products?status=DRAFT"
          />
          <Count
            label="Active products"
            query={active}
            hint="In the shop now"
            href="/admin/products?status=ACTIVE"
          />
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[1.25fr_1fr]">
          <Card
            title="Latest orders"
            aside={
              <Link href="/admin/orders" className={LINK}>
                All orders
              </Link>
            }
          >
            {!orders.data ? (
              <LoadState
                what="The orders"
                error={orders.error}
                onRetry={orders.refetch}
                rows="h-10"
              />
            ) : orders.data.items.length > 0 ? (
              <DataTable caption="Latest orders" columns={ORDER_COLUMNS} rows={orders.data.items} />
            ) : (
              <p className="text-muted-foreground">No orders yet.</p>
            )}
          </Card>
          <Card
            title="Latest activity"
            aside={
              <Link href="/admin/audit-log" className={LINK}>
                Audit log
              </Link>
            }
          >
            {!activity.data ? (
              <LoadState
                what="The activity"
                error={activity.error}
                onRetry={activity.refetch}
                rows="h-10"
              />
            ) : (
              <ul>
                {activity.data.items.map((entry) => (
                  <li key={entry.id} className="flex flex-col gap-0.5 border-b py-3 last:border-0">
                    <span className="flex justify-between gap-4">
                      <span className="font-semibold">{auditTitle(entry)}</span>
                      <span className="num shrink-0 text-muted-foreground">
                        {recent(entry.createdAt)}
                      </span>
                    </span>
                    <span className="break-words text-muted-foreground">
                      {[entry.entityLabel, auditSummary(entry)].filter(Boolean).join(' · ')}
                    </span>
                    <span>
                      <Who actor={entry.actor} agent={entry.agent} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}
