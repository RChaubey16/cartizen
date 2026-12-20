import { AdminProductListQuerySchema } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { ProductsView } from '@/components/admin/products-view';

export const metadata: Metadata = { title: 'Products' };

/**
 * All products, with the filters in the address. Filters that make no sense are ignored.
 *
 * @param props - The query.
 * @returns The page.
 */
export default async function ProductsPage({ searchParams }: PageProps<'/admin/products'>) {
  const query = AdminProductListQuerySchema.safeParse(await searchParams);
  return <ProductsView query={query.data ?? AdminProductListQuerySchema.parse({})} />;
}
