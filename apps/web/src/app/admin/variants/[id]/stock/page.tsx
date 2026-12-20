import { PaginationQuerySchema } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { StockView } from '@/components/admin/stock-view';

export const metadata: Metadata = { title: 'Stock' };

/**
 * The stock of one variant and how it came about.
 *
 * @param props - The route parameters and the query.
 * @returns The page.
 */
export default async function StockPage({
  params,
  searchParams,
}: PageProps<'/admin/variants/[id]/stock'>) {
  const { page } = await searchParams;
  return (
    <StockView
      variantId={(await params).id}
      page={PaginationQuerySchema.safeParse({ page }).data?.page ?? 1}
    />
  );
}
