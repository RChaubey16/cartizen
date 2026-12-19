import type { CategoryNode, CategoryRef } from '@cartizen/contracts';

export type CategoryRow = {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
};

/**
 * Builds the nested category tree. Siblings are ordered by sortOrder, then name.
 * productCount includes products in all descendant categories. Rows that are
 * unreachable from a root (orphans or cycles) are left out.
 *
 * @param rows - Every category, flat.
 * @param directProductCounts - Listable products per category, not counting subcategories.
 * @returns The root categories, each with its children nested.
 */
export function buildCategoryTree(
  rows: readonly CategoryRow[],
  directProductCounts: ReadonlyMap<string, number>,
): CategoryNode[] {
  const childrenByParent = new Map<string | null, CategoryRow[]>();
  for (const row of rows) {
    const siblings = childrenByParent.get(row.parentId) ?? [];
    siblings.push(row);
    childrenByParent.set(row.parentId, siblings);
  }
  for (const siblings of childrenByParent.values()) {
    siblings.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  const build = (row: CategoryRow): CategoryNode => {
    const children = (childrenByParent.get(row.id) ?? []).map(build);
    const productCount =
      (directProductCounts.get(row.id) ?? 0) +
      children.reduce((sum, child) => sum + child.productCount, 0);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      productCount,
      children,
    };
  };

  return (childrenByParent.get(null) ?? []).map(build);
}

/** Constant-time lookups over a category tree. */
export class CategoryIndex {
  private readonly byId = new Map<string, CategoryNode>();
  private readonly bySlug = new Map<string, CategoryNode>();
  private readonly parentById = new Map<string, CategoryNode | null>();

  constructor(readonly roots: readonly CategoryNode[]) {
    const visit = (node: CategoryNode, parent: CategoryNode | null) => {
      this.byId.set(node.id, node);
      this.bySlug.set(node.slug, node);
      this.parentById.set(node.id, parent);
      node.children.forEach((child) => visit(child, node));
    };
    roots.forEach((root) => visit(root, null));
  }

  /**
   * Finds a category by id or slug.
   *
   * @param idOrSlug - A category id or slug.
   * @returns The category node, or undefined when there is no match.
   */
  find(idOrSlug: string): CategoryNode | undefined {
    return this.byId.get(idOrSlug) ?? this.bySlug.get(idOrSlug);
  }

  /**
   * Collects a category's id plus the ids of all its descendants, so filtering by a
   * parent category also matches products in its subcategories.
   *
   * @param node - The category to start from.
   * @returns The ids, the category's own first.
   */
  descendantIds(node: CategoryNode): string[] {
    return [node.id, ...node.children.flatMap((child) => this.descendantIds(child))];
  }

  /**
   * Builds the path from the root down to a category, for breadcrumb navigation.
   *
   * @param categoryId - The category id.
   * @returns The path, root first; empty if the category is unknown.
   */
  breadcrumbs(categoryId: string): CategoryRef[] {
    const path: CategoryRef[] = [];
    let current = this.byId.get(categoryId);
    while (current) {
      path.unshift({ id: current.id, slug: current.slug, name: current.name });
      current = this.parentById.get(current.id) ?? undefined;
    }
    return path;
  }
}
