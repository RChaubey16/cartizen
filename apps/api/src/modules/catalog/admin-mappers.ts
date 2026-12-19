import type { AdminCategory, AdminImage, AdminProduct, AdminVariant } from '@cartizen/contracts';
import { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { parseAttributes } from './product.mapper.js';

/** Everything an admin product view needs, in one query. */
export const ADMIN_PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  variants: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], include: { inventory: true } },
  images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.ProductInclude;

type AdminProductRow = Prisma.ProductGetPayload<{ include: typeof ADMIN_PRODUCT_INCLUDE }>;
type VariantRow = AdminProductRow['variants'][number];
type ImageRow = AdminProductRow['images'][number];
type CategoryRow = Prisma.CategoryGetPayload<object>;

/**
 * Maps a variant row to its admin shape, with price as money and current stock.
 *
 * @param row - The variant with its inventory row.
 * @returns The variant as returned by the admin API.
 */
export function toAdminVariant(row: VariantRow): AdminVariant {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    attributes: parseAttributes(row.attributes),
    price: { amount: row.priceMinor, currency: row.currency },
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    stock: row.inventory?.availableQuantity ?? 0,
  };
}

/**
 * Maps an image row to its admin shape.
 *
 * @param row - The image row.
 * @returns The image as returned by the admin API.
 */
export function toAdminImage(row: ImageRow): AdminImage {
  return {
    id: row.id,
    url: row.url,
    altText: row.altText,
    variantId: row.variantId,
    sortOrder: row.sortOrder,
  };
}

/**
 * Maps a product row, loaded with ADMIN_PRODUCT_INCLUDE, to its full admin shape.
 *
 * @param row - The product with category, variants (and stock) and images.
 * @returns The product as returned by the admin API.
 */
export function toAdminProduct(row: AdminProductRow): AdminProduct {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status,
    isFeatured: row.isFeatured,
    category: row.category,
    variants: row.variants.map(toAdminVariant),
    images: row.images.map(toAdminImage),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Maps a category row to its admin shape.
 *
 * @param row - The category row.
 * @returns The category as returned by the admin API.
 */
export function toAdminCategory(row: CategoryRow): AdminCategory {
  return {
    id: row.id,
    parentId: row.parentId,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Turns a unique-constraint violation that slipped past the pre-checks (e.g. a
 * concurrent insert) into CONFLICT; rethrows anything else unchanged.
 *
 * @param error - The error raised by the write.
 * @param message - The client-safe CONFLICT message.
 * @returns Never; it always throws.
 */
export function rethrowUniqueViolation(error: unknown, message: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw AppException.conflict(message);
  }
  throw error;
}
