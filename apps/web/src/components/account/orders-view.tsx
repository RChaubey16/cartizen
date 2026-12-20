'use client';

import { type OrderStatus, OrderStatusSchema, type OrderSummary } from '@cartizen/contracts';
import { ChevronRight, Package } from 'lucide-react';
import Link from 'next/link';
import { ProductImage } from '@/components/product/product-image';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { Pagination } from '@/components/ui/pagination';
import { orderStatusLabel, StatusBadge } from '@/components/ui/status-badge';
import { ORDERS_PER_PAGE, useOrders } from '@/lib/api/queries';
import { count, date, price } from '@/lib/format';
import { AccountHeading } from './account-heading';

/**
 * Builds the address of a filtered page of orders.
 *
 * @param status - The status to show; undefined for all.
 * @param page - The page, from 1.
 * @returns The address.
 */
function ordersHref(status: OrderStatus | undefined, page = 1): string {
  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
  return query ? `/account/orders?${query}` : '/account/orders';
}

/**
 * One order in the list. The whole row leads to the order.
 *
 * @param props - The order.
 * @returns The row.
 */
function OrderRow({ order }: { order: OrderSummary }) {
  return (
    <li className="border-b">
      <Link
        href={`/account/orders/${order.id}`}
        className="group flex items-center gap-4 py-4 hover:bg-muted lg:gap-5"
      >
        <ProductImage
          image={order.imageUrl ? { url: order.imageUrl, altText: '' } : null}
          sizes="80px"
          className="size-16 shrink-0 self-start text-[0px] lg:size-20 [&_svg]:size-5"
        />
        <span className="num flex min-w-0 flex-1 flex-col gap-0.5 text-[15px] lg:grid lg:grid-cols-[1.6fr_1fr_0.8fr_1fr_1.3fr] lg:items-center lg:gap-4">
          <span className="tok font-semibold underline-offset-4 group-hover:underline">
            {order.orderNumber}
          </span>
          <span className="flex gap-1.5 text-sm text-muted-foreground lg:contents lg:text-[15px]">
            <span className="lg:text-foreground">{date(order.placedAt)}</span>
            <span aria-hidden className="lg:hidden">
              ·
            </span>
            <span>{count(order.itemCount, 'item')}</span>
          </span>
          <span className="font-semibold">{price(order.total)}</span>
          <StatusBadge order={order.status} />
        </span>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </Link>
    </li>
  );
}

/**
 * The order history.
 *
 * @param props - The status filter and the page.
 * @returns The page's content.
 */
export function OrdersView({ status, page }: { status: OrderStatus | undefined; page: number }) {
  const { data, error, refetch, isPlaceholderData } = useOrders(status, page);
  return (
    <>
      <AccountHeading title="Orders">{data && count(data.total, 'order')}</AccountHeading>
      <nav
        aria-label="Filter by status"
        className="relative -mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
      >
        {[undefined, ...OrderStatusSchema.options].map((option) => (
          <Link
            key={option ?? 'all'}
            href={ordersHref(option)}
            scroll={false}
            aria-current={option === status ? 'true' : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-full bg-secondary px-4 text-[15px] font-medium hover:bg-accent aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground lg:min-h-10"
          >
            {option ? orderStatusLabel(option) : 'All'}
          </Link>
        ))}
      </nav>
      {!data ? (
        <LoadState what="Your orders" error={error} onRetry={refetch} />
      ) : data.items.length > 0 ? (
        <div aria-busy={isPlaceholderData} className="aria-busy:opacity-50">
          <ul className="border-t border-foreground">
            {data.items.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
          <Pagination
            page={page}
            pageSize={ORDERS_PER_PAGE}
            total={data.total}
            href={(target) => ordersHref(status, target)}
          />
        </div>
      ) : (
        <EmptyState
          icon={Package}
          title={status ? 'No orders with this status' : 'No orders yet'}
          action={
            <Button asChild variant={status ? 'outline' : 'primary'}>
              {status || page > 1 ? (
                <Link href="/account/orders">See all orders</Link>
              ) : (
                <Link href="/search">Start shopping</Link>
              )}
            </Button>
          }
        >
          {status ? undefined : 'Orders you place show up here.'}
        </EmptyState>
      )}
    </>
  );
}
