import { Injectable } from '@nestjs/common';
import type { Prisma } from '@cartizen/database';
import type {
  ProductDetail,
  ProductImage,
  ProductSummary,
  ProductVariant,
} from '@cartizen/contracts';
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
/**
 * What cart and checkout need to know about a variant, read live (never cached)
 * so prices and visibility are always current.
 */
export type VariantSnapshot = {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  sku: string;
  attributes: Record<string, string>;
  priceMinor: number;
  currency: string;
  /** The variant's own image, else the product's first image. */
  image: ProductImage | null;
  /** The product is ACTIVE and the variant is active. */
  purchasable: boolean;
};

type CachedProduct = Omit<ProductDetail, 'inStock' | 'variants' | 'breadcrumbs'> & {
  variants: Omit<ProductVariant, 'availability' | 'quantityRemaining'>[];
};

/**
 * Tells a UUID apart from a slug, so lookups can use the right column.
 *
 * @param value - A product id or slug from the URL.
 * @returns True when the value is a UUID.
 */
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
   * Resolves a product id or slug to the id of a publicly listable product.
   * Visibility is checked against the database on every call (never cached),
   * so archiving a product hides it immediately. Throws NOT_FOUND when no
   * listable product matches.
   *
   * @param idOrSlug - The product id or slug.
   * @returns The product id.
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

  /**
   * Fetches a listable product's details. Content comes from cache when
   * possible; stock and breadcrumbs are always read live. Throws NOT_FOUND
   * when the product is not public.
   *
   * @param idOrSlug - The product id or slug.
   * @returns The product details with live availability.
   */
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
   * Builds product cards for the given ids, keeping their order. Products that
   * stopped being listable since the ids were found are left out.
   *
   * @param ids - Product ids in display order.
   * @returns The product cards.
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
            take: 2,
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
          hoverImage: row.images[1] ?? null,
          priceRange: toPriceRange(row.variants),
          inStock: row.variants.some((variant) => (quantities.get(variant.id) ?? 0) > 0),
          rating: ratings.get(id) ?? { average: null, count: 0 },
        },
      ];
    });
  }

  /**
   * Finds an active variant of a listable product. Throws NOT_FOUND otherwise.
   *
   * @param variantId - The variant id.
   * @returns The variant id and SKU.
   */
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

  /**
   * Reads variants for cart and checkout, straight from the database (never
   * cached), including ones that are no longer for sale so the cart can still
   * show what they were. Unknown ids are left out.
   *
   * @param variantIds - The variants to look up.
   * @param db - The open transaction to read in, when called from one (e.g. checkout),
   *   so the read doesn't need a second pool connection.
   * @returns A map from variant id to its current details and whether it can be bought.
   */
  async getVariantSnapshots(
    variantIds: readonly string[],
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Map<string, VariantSnapshot>> {
    if (variantIds.length === 0) return new Map();
    const rows = await db.productVariant.findMany({
      where: { id: { in: [...variantIds] } },
      include: {
        product: {
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 1 },
          },
        },
        images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 1 },
      },
    });
    return new Map(
      rows.map((row) => {
        const image = row.images[0] ?? row.product.images[0] ?? null;
        return [
          row.id,
          {
            variantId: row.id,
            productId: row.product.id,
            productSlug: row.product.slug,
            productName: row.product.name,
            variantName: row.name,
            sku: row.sku,
            attributes: parseAttributes(row.attributes),
            priceMinor: row.priceMinor,
            currency: row.currency,
            image: image
              ? { id: image.id, url: image.url, altText: image.altText, variantId: image.variantId }
              : null,
            purchasable: row.isActive && row.product.status === 'ACTIVE',
          },
        ];
      }),
    );
  }

  /**
   * Clears a product's cached content. Call after any change to the product,
   * its variants, images or reviews.
   *
   * @param productId - The product id.
   * @returns Resolves once the cache entry is deleted.
   */
  async invalidate(productId: string): Promise<void> {
    await this.cache.delete(CATALOG_CACHE.productKey(productId));
  }

  /**
   * Loads the cacheable part of a product: everything except stock and
   * breadcrumbs.
   *
   * @param id - The product id.
   * @returns The cacheable product, or null if it is missing or has no active variants.
   */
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
