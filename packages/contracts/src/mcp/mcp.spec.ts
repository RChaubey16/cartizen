import { describe, expect, it } from '@jest/globals';
import {
  CheckProductInventoryInputSchema,
  GetProductReviewsInputSchema,
  MCP_MAX_PAGE_SIZE,
  SearchProductsInputSchema,
} from './tools.js';

describe('SearchProductsInputSchema', () => {
  it('needs no arguments and applies agent-sized paging', () => {
    expect(SearchProductsInputSchema.parse({})).toEqual({ page: 1, pageSize: 10 });
  });

  it.each([
    ['a misspelled filter', { maxprice: 1000 }],
    ['a number sent as text', { maxPrice: '1000' }],
    ['a fractional price', { maxPrice: 24.99 }],
    ['a reversed price range', { minPrice: 500, maxPrice: 100 }],
    ['an oversized page', { pageSize: MCP_MAX_PAGE_SIZE + 1 }],
    ['an absurdly deep page', { page: 1e15 }],
    ['an unknown sort', { sort: 'random' }],
    ['an oversized query', { query: 'x'.repeat(101) }],
    ['a malformed category', { category: '../etc' }],
  ])('rejects %s', (_name, input) => {
    expect(SearchProductsInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('other tool inputs', () => {
  it('requires a product for reviews', () => {
    expect(GetProductReviewsInputSchema.safeParse({}).success).toBe(false);
    expect(GetProductReviewsInputSchema.parse({ product: 'a-b' }).sort).toBe('newest');
  });

  it('requires a UUID for inventory', () => {
    expect(CheckProductInventoryInputSchema.safeParse({ variantId: 'TR-9' }).success).toBe(false);
  });
});
