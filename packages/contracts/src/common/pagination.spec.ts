import { describe, expect, it } from '@jest/globals';
import { z } from 'zod';
import { MAX_PAGE_SIZE, PaginationQuerySchema, paginatedResponseSchema } from './pagination.js';

describe('PaginationQuerySchema', () => {
  it('applies defaults when values are missing', () => {
    expect(PaginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('coerces query-string values', () => {
    expect(PaginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { pageSize: String(MAX_PAGE_SIZE + 1) },
  ])('rejects invalid input %o', (input) => {
    expect(PaginationQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('paginatedResponseSchema', () => {
  it('validates the standard paginated shape', () => {
    const schema = paginatedResponseSchema(z.object({ id: z.string() }));
    const result = schema.safeParse({ items: [{ id: 'a' }], page: 1, pageSize: 20, total: 1 });
    expect(result.success).toBe(true);
  });
});
