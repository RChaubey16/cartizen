import { describe, expect, it } from '@jest/globals';
import { IdOrSlugSchema, SlugSchema } from './common.js';
import { ProductSearchQuerySchema } from './product.js';

describe('ProductSearchQuerySchema', () => {
  it('parses a full query string', () => {
    expect(
      ProductSearchQuerySchema.parse({
        q: '  backpack ',
        category: 'bags',
        minPrice: '1000',
        maxPrice: '50000',
        inStockOnly: 'true',
        featured: 'false',
        sort: 'price_asc',
        page: '2',
      }),
    ).toEqual({
      q: 'backpack',
      category: 'bags',
      minPrice: 1000,
      maxPrice: 50000,
      inStockOnly: true,
      featured: false,
      sort: 'price_asc',
      page: 2,
      pageSize: 20,
    });
  });

  it('treats "false" as false, not truthy', () => {
    expect(ProductSearchQuerySchema.parse({ inStockOnly: 'false' }).inStockOnly).toBe(false);
  });

  it('rejects minPrice greater than maxPrice', () => {
    const result = ProductSearchQuerySchema.safeParse({ minPrice: '500', maxPrice: '100' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['minPrice']);
  });

  it.each([{ sort: 'random' }, { minPrice: '-1' }, { minPrice: '9.99' }, { q: '' }])(
    'rejects invalid input %o',
    (input) => {
      expect(ProductSearchQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('slugs and references', () => {
  it('accepts kebab-case slugs only', () => {
    expect(SlugSchema.safeParse('everyday-backpack').success).toBe(true);
    expect(SlugSchema.safeParse('Everyday Backpack').success).toBe(false);
    expect(SlugSchema.safeParse('-leading').success).toBe(false);
  });

  it('accepts both UUIDs and slugs as references', () => {
    expect(IdOrSlugSchema.safeParse('019b3a4e-7c1d-7f00-8000-0123456789ab').success).toBe(true);
    expect(IdOrSlugSchema.safeParse('everyday-backpack').success).toBe(true);
    expect(IdOrSlugSchema.safeParse('../etc/passwd').success).toBe(false);
  });
});
