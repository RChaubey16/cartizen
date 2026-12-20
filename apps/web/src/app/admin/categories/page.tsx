import type { Metadata } from 'next';
import { CategoriesView } from '@/components/admin/categories-view';

export const metadata: Metadata = { title: 'Categories' };

/**
 * The category tree and its editor.
 *
 * @returns The page.
 */
export default function CategoriesPage() {
  return <CategoriesView />;
}
