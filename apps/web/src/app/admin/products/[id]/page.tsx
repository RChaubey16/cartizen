import type { Metadata } from 'next';
import { ProductEditor } from '@/components/admin/product-editor';

export const metadata: Metadata = { title: 'Edit product' };

/**
 * Edits a product with its variants and images.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function ProductEditPage({ params }: PageProps<'/admin/products/[id]'>) {
  const { id } = await params;
  return <ProductEditor key={id} productId={id} />;
}
