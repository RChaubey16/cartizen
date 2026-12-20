import type { Metadata } from 'next';
import { NewProductView } from '@/components/admin/new-product-view';

export const metadata: Metadata = { title: 'New product' };

/**
 * Creates a draft product.
 *
 * @returns The page.
 */
export default function NewProductPage() {
  return <NewProductView />;
}
