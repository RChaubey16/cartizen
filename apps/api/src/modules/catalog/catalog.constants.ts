import type { Prisma } from '@cartizen/database';

/**
 * The single definition of "publicly listable": ACTIVE with at least one
 * active variant. Product search applies the same rule in SQL.
 */
export const PUBLIC_PRODUCT_WHERE = {
  status: 'ACTIVE',
  variants: { some: { isActive: true } },
} satisfies Prisma.ProductWhereInput;

const CACHE_PREFIX = 'catalog:v1';

export const CATALOG_CACHE = {
  categoryTreeKey: `${CACHE_PREFIX}:categories`,
  categoryTreeTtlSeconds: 600,
  productKey: (productId: string) => `${CACHE_PREFIX}:product:${productId}`,
  productTtlSeconds: 300,
} as const;
