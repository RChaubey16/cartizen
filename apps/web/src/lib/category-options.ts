import type { AdminCategory } from '@cartizen/contracts';

/**
 * Lists every category under its full name, in the order of the tree.
 *
 * @param categories - The flat list, already in display order.
 * @param parentId - Where to start; null for the top level.
 * @param prefix - The names above, e.g. "Footwear › ".
 * @returns Options for a select field, e.g. "Footwear › Sneakers".
 */
export function categoryOptions(
  categories: AdminCategory[],
  parentId: string | null = null,
  prefix = '',
): { value: string; label: string }[] {
  return categories
    .filter((category) => category.parentId === parentId)
    .flatMap((category) => [
      { value: category.id, label: prefix + category.name },
      ...categoryOptions(categories, category.id, `${prefix}${category.name} › `),
    ]);
}
