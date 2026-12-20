import { describe, expect, it } from '@jest/globals';
import { listingHref, listingQuery, pageNumbers, parseListing } from './listing';

describe('listing addresses', () => {
  it('reads every filter and writes the same address back', () => {
    const listing = parseListing(
      { min: '2000', max: '8000', inStock: 'true', sort: 'price_asc', page: '2' },
      'footwear',
    );
    expect(listingHref(listing)).toBe(
      '/categories/footwear?min=2000&max=8000&inStock=true&sort=price_asc&page=2',
    );
    expect(listingQuery(listing)).toEqual({
      category: 'footwear',
      minPrice: '200000',
      maxPrice: '800000',
      inStockOnly: 'true',
      sort: 'price_asc',
      page: '2',
      pageSize: '12',
    });
  });

  it.each([
    { min: 'abc', max: '-5', page: '0', sort: 'random' },
    { min: '900', max: '100' },
    { sort: 'relevance' },
    { sort: 'newest', q: '  ' },
    { page: '1e9', min: '99999999999' },
  ])('drops values that make no sense: %o', (params) => {
    expect(listingHref(parseListing(params))).toBe('/search');
  });

  it('keeps newest as an explicit choice when searching', () => {
    expect(listingHref(parseListing({ q: 'tea & mugs', sort: 'newest' }))).toBe(
      '/search?q=tea+%26+mugs&sort=newest',
    );
    expect(listingQuery(parseListing({ q: 'tea' }))['sort']).toBe('relevance');
  });
});

describe('pageNumbers', () => {
  it.each([
    [1, 1, [1]],
    [1, 8, [1, 2, null, 8]],
    [4, 8, [1, null, 3, 4, 5, null, 8]],
    [2, 3, [1, 2, 3]],
  ])('page %i of %i', (page, pages, expected) => {
    expect(pageNumbers(page, pages)).toEqual(expected);
  });
});
