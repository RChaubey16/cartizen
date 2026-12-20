import { z } from 'zod';
import { MoneySchema } from '../common/money.js';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';
import { CategoryRefSchema, IdOrSlugSchema, RatingSummarySchema } from './common.js';

export const AvailabilitySchema = z.enum(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']);
export type Availability = z.infer<typeof AvailabilitySchema>;

export const ProductImageSchema = z
  .object({
    id: z.uuid(),
    url: z.url(),
    altText: z.string(),
    /** Set when the image shows one specific variant. */
    variantId: z.uuid().nullable(),
  })
  .meta({ id: 'ProductImage' });
export type ProductImage = z.infer<typeof ProductImageSchema>;

export const PriceRangeSchema = z
  .object({ min: MoneySchema, max: MoneySchema })
  .meta({ id: 'PriceRange' });
export type PriceRange = z.infer<typeof PriceRangeSchema>;

const productSummaryFields = {
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  category: CategoryRefSchema,
  /** Lowest and highest price across active variants. */
  priceRange: PriceRangeSchema,
  /** True when at least one active variant can be bought. */
  inStock: z.boolean(),
  rating: RatingSummarySchema,
  isFeatured: z.boolean(),
};

export const ProductSummarySchema = z
  .object({
    ...productSummaryFields,
    /** Primary image, or null if the product has none. */
    image: ProductImageSchema.nullable(),
    /** The second image, e.g. to show on hover; null if there is none. */
    hoverImage: ProductImageSchema.nullable(),
  })
  .meta({ id: 'ProductSummary' });
export type ProductSummary = z.infer<typeof ProductSummarySchema>;

/** Variant option values, e.g. { color: "Black", size: "M" }. */
export const VariantAttributesSchema = z.record(z.string(), z.string());

export const ProductVariantSchema = z
  .object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    attributes: VariantAttributesSchema,
    price: MoneySchema,
    availability: AvailabilitySchema,
    /** Exact units left, shown only when stock is low; otherwise null. */
    quantityRemaining: z.number().int().min(0).nullable(),
  })
  .meta({ id: 'ProductVariant' });
export type ProductVariant = z.infer<typeof ProductVariantSchema>;

/** A selectable option derived from variant attributes, e.g. { name: "size", values: ["S","M"] }. */
export const ProductOptionSchema = z
  .object({ name: z.string(), values: z.array(z.string()) })
  .meta({ id: 'ProductOption' });
export type ProductOption = z.infer<typeof ProductOptionSchema>;

export const ProductDetailSchema = z
  .object({
    ...productSummaryFields,
    description: z.string(),
    /** Category path from the root down to the product's category. */
    breadcrumbs: z.array(CategoryRefSchema),
    images: z.array(ProductImageSchema),
    options: z.array(ProductOptionSchema),
    variants: z.array(ProductVariantSchema),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'ProductDetail' });
export type ProductDetail = z.infer<typeof ProductDetailSchema>;

export const ProductSortSchema = z.enum([
  'relevance',
  'newest',
  'price_asc',
  'price_desc',
  'name_asc',
]);
export type ProductSort = z.infer<typeof ProductSortSchema>;

/** Prices are integer minor units of the store currency (paise for INR). */
const priceFilter = z.coerce.number().int().min(0).max(2_147_483_647);

export const ProductSearchQuerySchema = PaginationQuerySchema.extend({
  /** Free-text search over name and description; typo tolerant. */
  q: z.string().trim().min(1).max(100).optional(),
  /** Category id or slug; includes all descendant categories. */
  category: IdOrSlugSchema.optional(),
  minPrice: priceFilter.optional(),
  maxPrice: priceFilter.optional(),
  inStockOnly: z.stringbool().optional(),
  featured: z.stringbool().optional(),
  /** Defaults to "relevance" when `q` is set, otherwise "newest". */
  sort: ProductSortSchema.optional(),
}).refine(
  (query) =>
    query.minPrice === undefined ||
    query.maxPrice === undefined ||
    query.minPrice <= query.maxPrice,
  { message: 'minPrice must not be greater than maxPrice', path: ['minPrice'] },
);
export type ProductSearchQuery = z.infer<typeof ProductSearchQuerySchema>;

export const ProductListResponseSchema = paginatedResponseSchema(ProductSummarySchema).meta({
  id: 'ProductListResponse',
});
export type ProductListResponse = z.infer<typeof ProductListResponseSchema>;

export const ProductRefParamSchema = IdOrSlugSchema;
