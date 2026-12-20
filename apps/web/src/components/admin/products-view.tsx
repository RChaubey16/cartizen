'use client';

import {
  type AdminProductListQuery,
  type AdminProductSummary,
  ProductStatusSchema,
} from '@cartizen/contracts';
import { Check, Plus, Tag } from 'lucide-react';
import Link from 'next/link';
import { ProductImage } from '@/components/product/product-image';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { ROWS_PER_PAGE, useAdminCategories, useAdminProducts } from '@/lib/api/admin';
import { words } from '@/lib/audit';
import { categoryOptions } from '@/lib/category-options';
import { count, date } from '@/lib/format';
import { useQueryState } from '@/lib/use-query-state';
import { AdminPage, type Column, DataTable, SearchField, SMALL_FIELD } from './parts';

/** Select fields can't hold an empty value. */
const ALL = 'all';

/**
 * The products table with its filters.
 *
 * @param props - The filters from the address.
 * @returns The page.
 */
export function ProductsView({ query }: { query: AdminProductListQuery }) {
  const { q, status, categoryId, page } = query;
  const { href, set } = useQueryState();
  const { data, error, refetch, isPlaceholderData } = useAdminProducts({
    q,
    status,
    categoryId,
    page,
    pageSize: ROWS_PER_PAGE,
  });
  const { data: categories = [] } = useAdminCategories();
  const options = categoryOptions(categories);
  const paths = new Map(options.map(({ value, label }) => [value, label]));
  const filtered = Boolean(q || status || categoryId);

  const columns: Column<AdminProductSummary>[] = [
    {
      header: 'Name',
      cell: (product) => (
        <Link
          href={`/admin/products/${product.id}`}
          className="flex min-w-44 items-center gap-3 font-medium underline-offset-4 hover:underline"
        >
          <ProductImage
            image={product.imageUrl ? { url: product.imageUrl, altText: '' } : null}
            sizes="40px"
            className="size-10 shrink-0 text-[0px] [&_svg]:size-4"
          />
          <span className="line-clamp-2">{product.name}</span>
        </Link>
      ),
    },
    { header: 'Status', cell: (product) => <StatusBadge product={product.status} /> },
    {
      header: 'Category',
      wide: true,
      cell: (product) => paths.get(product.category.id) ?? product.category.name,
    },
    {
      header: 'Variants',
      right: true,
      cell: (product) => `${product.activeVariantCount}/${product.variantCount}`,
    },
    {
      header: 'Stock',
      right: true,
      cell: ({ totalStock }) =>
        totalStock > 0 ? (
          totalStock.toLocaleString('en-IN')
        ) : (
          <span className="whitespace-nowrap text-muted-foreground">0 · none left</span>
        ),
    },
    {
      header: 'Featured',
      wide: true,
      cell: ({ isFeatured }) =>
        isFeatured ? <Check className="size-4" aria-label="Yes" /> : <span aria-label="No">—</span>,
    },
    {
      header: 'Updated',
      cell: (product) => <span className="whitespace-nowrap">{date(product.updatedAt)}</span>,
    },
  ];

  return (
    <AdminPage
      title="Products"
      action={
        <Button asChild size="sm">
          <Link href="/admin/products/new">
            <Plus className="size-4" aria-hidden />
            New product
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            label="Search by name or SKU"
            value={q ?? ''}
            onSearch={(text) => set({ q: text })}
          />
          <Select
            label="Status"
            className={`${SMALL_FIELD} w-40`}
            value={status ?? ALL}
            onChange={(value) => set({ status: value === ALL ? undefined : value })}
            options={[
              { value: ALL, label: 'All statuses' },
              ...ProductStatusSchema.options.map((value) => ({ value, label: words(value) })),
            ]}
          />
          <Select
            label="Category"
            className={`${SMALL_FIELD} w-56`}
            value={categoryId ?? ALL}
            onChange={(value) => set({ categoryId: value === ALL ? undefined : value })}
            options={[{ value: ALL, label: 'All categories' }, ...options]}
          />
          {data && (
            <span role="status" className="num ml-auto text-muted-foreground">
              {count(data.total, 'product')}
            </span>
          )}
        </div>
        {!data ? (
          <LoadState what="The products" error={error} onRetry={refetch} rows="h-12" />
        ) : data.items.length > 0 ? (
          <div>
            <DataTable
              caption="Products"
              columns={columns}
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
            icon={Tag}
            title={filtered ? 'No products match' : 'No products yet'}
            action={
              <Button asChild size="sm">
                {filtered ? (
                  <Link href="/admin/products">Clear filters</Link>
                ) : (
                  <Link href="/admin/products/new">New product</Link>
                )}
              </Button>
            }
          />
        )}
      </div>
    </AdminPage>
  );
}
