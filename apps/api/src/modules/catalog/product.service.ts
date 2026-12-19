import { Injectable } from '@nestjs/common';
import type { ProductDetail, ProductSummary, ProductVariant } from '@cartizen/contracts';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { toAvailability } from '../inventory/availability.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { CATALOG_CACHE, PUBLIC_PRODUCT_WHERE } from './catalog.constants.js';
import { CategoryService } from './category.service.js';
import { deriveOptions, parseAttributes, toPriceRange } from './product.mapper.js';

/**
 * The cacheable part of a product. Stock and breadcrumbs are left out and added
 * per request, so availability is always current and category renames apply
 * without touching product cache entries.
 */
type CachedProduct = Omit<ProductDetail, 'inStock' | 'variants' | 'breadcrumbs'> & {
  variants: Omit<ProductVariant, 'availability' | 'quantityRemaining'>[];
};

const isUuid = (value: string) => z.uuid().safeParse(value).success;

@Injectable()
export class ProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly categories: CategoryService,
    private readonly inventory: InventoryService,
    private readonly reviews: ReviewsService,
  ) {}

  /**
   * Resolves an id or slug to a publicly listable product id. Visibility is
   * checked against the database on every call (never cached), so archiving a
   * product hides it immediately.
   */
  async resolvePublicId(idOrSlug: string): Promise<string> {
    const product = await this.prisma.product.findFirst({
      where: {
        ...(isUuid(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug }),
        ...PUBLIC_PRODUCT_WHERE,
      },
      select: { id: true },
    });
    if (!product) {
      throw AppException.notFound('Product not found');
    }
    return product.id;
  }

  async getDetail(idOrSlug: string): Promise<ProductDetail> {
    const id = await this.resolvePublicId(idOrSlug);
    const cached = await this.cache.getOrSet(
      CATALOG_CACHE.productKey(id),
      CATALOG_CACHE.productTtlSeconds,
      () => this.loadCacheable(id),
    );
    if (!cached) {
      throw AppException.notFound('Product not found');
    }

    const [quantities, breadcrumbs] = await Promise.all([
      this.inventory.getQuantities(cached.variants.map((variant) => variant.id)),
      this.categories.breadcrumbs(cached.category.id),
    ]);
    const variants = cached.variants.map((variant): ProductVariant => ({
      ...variant,
      ...toAvailability(quantities.get(variant.id)),
    }));

    return {
      ...cached,
      breadcrumbs,
      variants,
      inStock: variants.some((variant) => variant.availability !== 'OUT_OF_STOCK'),
    };
  }

  /**
   * Product cards for the given ids, in the same order. Products that stopped
   * being listable since the ids were found are left out.
   */
  async getSummaries(ids: readonly string[]): Promise<ProductSummary[]> {
    if (ids.length === 0) return [];

    const [rows, ratings] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: [...ids] }, ...PUBLIC_PRODUCT_WHERE },
        select: {
          id: true,
          slug: true,
          name: true,
          isFeatured: true,
          category: { select: { id: true, slug: true, name: true } },
          images: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            take: 1,
            select: { id: true, url: true, altText: true, variantId: true },
          },
          variants: {
            where: { isActive: true },
            select: { id: true, priceMinor: true, currency: true },
          },
        },
      }),
      this.reviews.getSummaries(ids),
    ]);
    const quantities = await this.inventory.getQuantities(
      rows.flatMap((row) => row.variants.map((variant) => variant.id)),
    );

    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id): ProductSummary[] => {
      const row = byId.get(id);
      if (!row || row.variants.length === 0) return [];
      return [
        {
          id: row.id,
          slug: row.slug,
          name: row.name,
          isFeatured: row.isFeatured,
          category: row.category,
          image: row.images[0] ?? null,
          priceRange: toPriceRange(row.variants),
          inStock: row.variants.some((variant) => (quantities.get(variant.id) ?? 0) > 0),
          rating: ratings.get(id) ?? { average: null, count: 0 },
        },
      ];
    });
  }

  /** An active variant of a listable product, or NOT_FOUND. */
  async findPublicVariant(variantId: string): Promise<{ id: string; sku: string }> {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, isActive: true, product: { status: 'ACTIVE' } },
      select: { id: true, sku: true },
    });
    if (!variant) {
      throw AppException.notFound('Variant not found');
    }
    return variant;
  }

  /** Call after any change to a product, its variants, images or reviews. */
  async invalidate(productId: string): Promise<void> {
    await this.cache.delete(CATALOG_CACHE.productKey(productId));
  }

  private async loadCacheable(id: string): Promise<CachedProduct | null> {
    const [product, ratings] = await Promise.all([
      this.prisma.product.findUnique({
        where: { id },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          isFeatured: true,
          createdAt: true,
          updatedAt: true,
          category: { select: { id: true, slug: true, name: true } },
          images: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            select: { id: true, url: true, altText: true, variantId: true },
          },
          variants: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              sku: true,
              name: true,
              attributes: true,
              priceMinor: true,
              currency: true,
            },
          },
        },
      }),
      this.reviews.getSummaries([id]),
    ]);
    if (!product || product.variants.length === 0) {
      return null;
    }

    const variants = product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      attributes: parseAttributes(variant.attributes),
      price: { amount: variant.priceMinor, currency: variant.currency },
    }));

    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      isFeatured: product.isFeatured,
      category: product.category,
      images: product.images,
      priceRange: toPriceRange(product.variants),
      rating: ratings.get(id) ?? { average: null, count: 0 },
      options: deriveOptions(variants),
      variants,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }
}
