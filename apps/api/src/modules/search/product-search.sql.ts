import { Prisma } from '@cartizen/database';
import type { ProductSort } from '@cartizen/contracts';

export type ProductSearchCriteria = {
  q?: string | undefined;
  /** Category ids to match (already expanded to include descendants). */
  categoryIds?: readonly string[] | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  inStockOnly?: boolean | undefined;
  featured?: boolean | undefined;
  sort?: ProductSort | undefined;
  page: number;
  pageSize: number;
};

/**
 * Chooses the effective sort order. `relevance` needs a text query; without one,
 * results are newest first.
 *
 * @param criteria - The search text and requested sort.
 * @returns The sort to apply.
 */
export function resolveSort(criteria: Pick<ProductSearchCriteria, 'q' | 'sort'>): ProductSort {
  const sort = criteria.sort ?? (criteria.q ? 'relevance' : 'newest');
  return sort === 'relevance' && !criteria.q ? 'newest' : sort;
}

/**
 * Escapes LIKE wildcards (`%`, `_` and backslash) so user input is matched literally.
 *
 * @param value - The raw search text.
 * @returns The text, safe to embed in a LIKE pattern.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Builds parameterized SQL for product search. Every user value is a bound
 * parameter (Prisma.sql), never string-concatenated.
 *
 * A product is listed when it is ACTIVE and has at least one active variant;
 * the inner join on active variants enforces the second rule. Price and stock
 * filters apply per variant, so a match means one variant satisfies all of them.
 *
 * Search is a read model across catalogue and inventory tables, which is why it
 * joins `inventory` directly instead of going through InventoryService.
 *
 * @param criteria - Text, filters, sort and pagination.
 * @returns A query counting all matches and a query for the requested page of ids.
 */
export function buildProductSearchSql(criteria: ProductSearchCriteria): {
  count: Prisma.Sql;
  page: Prisma.Sql;
} {
  const { q } = criteria;
  const textQuery = q ? Prisma.sql`websearch_to_tsquery('english', ${q})` : undefined;

  const conditions: Prisma.Sql[] = [Prisma.sql`p.status = 'ACTIVE'`, Prisma.sql`v.is_active`];
  if (criteria.categoryIds) {
    conditions.push(Prisma.sql`p.category_id = ANY(${[...criteria.categoryIds]}::uuid[])`);
  }
  if (criteria.featured !== undefined) {
    conditions.push(criteria.featured ? Prisma.sql`p.is_featured` : Prisma.sql`NOT p.is_featured`);
  }
  if (criteria.minPrice !== undefined) {
    conditions.push(Prisma.sql`v.price_minor >= ${criteria.minPrice}`);
  }
  if (criteria.maxPrice !== undefined) {
    conditions.push(Prisma.sql`v.price_minor <= ${criteria.maxPrice}`);
  }
  if (criteria.inStockOnly) {
    conditions.push(Prisma.sql`COALESCE(i.available_quantity, 0) > 0`);
  }
  if (q && textQuery) {
    // Full-text (stemmed) OR typo-tolerant trigram match OR plain substring.
    conditions.push(
      Prisma.sql`(p.search_vector @@ ${textQuery} OR ${q} <% p.name OR p.name ILIKE ${`%${escapeLike(q)}%`})`,
    );
  }

  const from = Prisma.sql`
    FROM products p
    JOIN product_variants v ON v.product_id = p.id
    LEFT JOIN inventory i ON i.variant_id = v.id
    WHERE ${Prisma.join(conditions, ' AND ')}`;

  const sort = resolveSort(criteria);
  const orderBy: Record<ProductSort, Prisma.Sql> = {
    relevance: textQuery
      ? Prisma.sql`ts_rank(p.search_vector, ${textQuery}) * 2 + word_similarity(${q ?? ''}, p.name) DESC, p.created_at DESC`
      : Prisma.sql`p.created_at DESC`,
    newest: Prisma.sql`p.created_at DESC`,
    price_asc: Prisma.sql`MIN(v.price_minor) ASC`,
    price_desc: Prisma.sql`MAX(v.price_minor) DESC`,
    name_asc: Prisma.sql`p.name ASC`,
  };

  const offset = (criteria.page - 1) * criteria.pageSize;

  return {
    count: Prisma.sql`SELECT COUNT(DISTINCT p.id)::int AS total ${from}`,
    page: Prisma.sql`
      SELECT p.id ${from}
      GROUP BY p.id
      ORDER BY ${orderBy[sort]}, p.id ASC
      LIMIT ${criteria.pageSize} OFFSET ${offset}`,
  };
}
