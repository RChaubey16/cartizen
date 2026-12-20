import type { CategoryNode } from '@cartizen/contracts';

/**
 * Finds a category and everything above it.
 *
 * @param tree - The category tree.
 * @param slug - The category's slug.
 * @returns The path from the top level down to the category; empty when unknown.
 */
export function categoryPath(tree: CategoryNode[], slug: string): CategoryNode[] {
  for (const category of tree) {
    if (category.slug === slug) return [category];
    const below = categoryPath(category.children, slug);
    if (below.length > 0) return [category, ...below];
  }
  return [];
}
