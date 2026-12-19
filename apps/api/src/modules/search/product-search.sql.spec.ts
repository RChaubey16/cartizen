import { describe, expect, it } from '@jest/globals';
import { buildProductSearchSql, escapeLike, resolveSort } from './product-search.sql.js';

const normalize = (sql: string) => sql.replace(/\s+/g, ' ').trim();

describe('resolveSort', () => {
  it('defaults to relevance with a query and newest without', () => {
    expect(resolveSort({ q: 'bag' })).toBe('relevance');
    expect(resolveSort({})).toBe('newest');
  });

  it('falls back to newest when relevance is requested without a query', () => {
    expect(resolveSort({ sort: 'relevance' })).toBe('newest');
  });

  it('keeps explicit sorts', () => {
    expect(resolveSort({ q: 'bag', sort: 'price_asc' })).toBe('price_asc');
  });
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});

describe('buildProductSearchSql', () => {
  it('only lists active products with active variants by default', () => {
    const { page, count } = buildProductSearchSql({ page: 1, pageSize: 20 });
    expect(normalize(page.sql)).toContain("WHERE p.status = 'ACTIVE' AND v.is_active");
    expect(normalize(count.sql)).toContain('COUNT(DISTINCT p.id)');
    expect(normalize(page.sql)).toContain('ORDER BY p.created_at DESC, p.id ASC');
    expect(page.values).toEqual([20, 0]);
  });

  it('binds every user value as a parameter', () => {
    const malicious = "'; DROP TABLE products; --";
    const { page } = buildProductSearchSql({
      q: malicious,
      categoryIds: ['019b3a4e-7c1d-7f00-8000-0123456789ab'],
      minPrice: 100,
      maxPrice: 900,
      page: 3,
      pageSize: 10,
    });
    expect(page.sql).not.toContain('DROP TABLE');
    expect(page.values).toEqual(
      expect.arrayContaining([
        malicious,
        100,
        900,
        10,
        20,
        ['019b3a4e-7c1d-7f00-8000-0123456789ab'],
      ]),
    );
  });

  it('adds filters only when requested', () => {
    const sql = normalize(
      buildProductSearchSql({ inStockOnly: true, featured: true, page: 1, pageSize: 20 }).page.sql,
    );
    expect(sql).toContain('COALESCE(i.available_quantity, 0) > 0');
    expect(sql).toContain('p.is_featured');
    expect(sql).not.toContain('price_minor >=');
    expect(sql).not.toContain('category_id');
  });

  it.each([
    ['price_asc', 'MIN(v.price_minor) ASC'],
    ['price_desc', 'MAX(v.price_minor) DESC'],
    ['name_asc', 'p.name ASC'],
  ] as const)('orders by %s', (sort, expected) => {
    expect(normalize(buildProductSearchSql({ sort, page: 1, pageSize: 20 }).page.sql)).toContain(
      `ORDER BY ${expected}, p.id ASC`,
    );
  });

  it('ranks by text relevance when searching', () => {
    const sql = normalize(buildProductSearchSql({ q: 'backpack', page: 1, pageSize: 20 }).page.sql);
    expect(sql).toContain('ts_rank(p.search_vector');
    expect(sql).toContain('word_similarity');
  });
});
