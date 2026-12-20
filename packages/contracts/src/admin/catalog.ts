import { z } from 'zod';
import { CategoryRefSchema, SlugSchema } from '../catalog/common.js';
import { VariantAttributesSchema } from '../catalog/product.js';
import { CurrencyCodeSchema, MoneySchema } from '../common/money.js';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';

/** Upper bound for one variant's price, in minor units (₹10,00,000.00). Guards against typos. */
export const MAX_PRICE_MINOR = 100_000_000;
export const MAX_STOCK_QUANTITY = 1_000_000;

export const ProductStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

/**
 * Allowed status changes. Products are never hard-deleted (orders will refer
 * to their variants), so ARCHIVED replaces delete and can be undone via DRAFT.
 */
export const PRODUCT_STATUS_TRANSITIONS: Record<ProductStatus, readonly ProductStatus[]> = {
  DRAFT: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['DRAFT', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

const name = z.string().trim().min(1).max(200);
const description = z.string().trim().max(10_000);
const sortOrder = z.number().int().min(0).max(10_000);
/** Images are referenced by URL for now; https only so pages never mix content. */
const ImageUrlSchema = z.url({ protocol: /^https$/, error: 'must be an https URL' }).max(2048);
const SkuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9-]{1,63}$/, 'must be 2-64 letters, digits or dashes');

// ─── Categories ─────────────────────────────────────────────────────────────

export const AdminCategorySchema = z
  .object({
    id: z.uuid(),
    parentId: z.uuid().nullable(),
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
    sortOrder: z.number().int(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'AdminCategory' });
export type AdminCategory = z.infer<typeof AdminCategorySchema>;

export const CreateCategoryRequestSchema = z
  .object({
    name,
    /** Generated from the name when omitted. */
    slug: SlugSchema.optional(),
    parentId: z.uuid().nullable().optional(),
    description: description.nullable().optional(),
    sortOrder: sortOrder.optional(),
  })
  .meta({ id: 'CreateCategoryRequest' });
export type CreateCategoryRequest = z.infer<typeof CreateCategoryRequestSchema>;

export const UpdateCategoryRequestSchema = z
  .object({
    name,
    slug: SlugSchema,
    parentId: z.uuid().nullable(),
    description: description.nullable(),
    sortOrder,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'provide at least one field' })
  .meta({ id: 'UpdateCategoryRequest' });
export type UpdateCategoryRequest = z.infer<typeof UpdateCategoryRequestSchema>;

// ─── Variants and images ────────────────────────────────────────────────────

export const AdminVariantSchema = z
  .object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    attributes: VariantAttributesSchema,
    price: MoneySchema,
    isActive: z.boolean(),
    sortOrder: z.number().int(),
    /** Units available to sell right now. */
    stock: z.number().int().min(0),
  })
  .meta({ id: 'AdminVariant' });
export type AdminVariant = z.infer<typeof AdminVariantSchema>;

/** One variant with the product it belongs to, e.g. for the stock page. */
export const AdminVariantDetailSchema = AdminVariantSchema.extend({
  product: z.object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    status: ProductStatusSchema,
  }),
}).meta({ id: 'AdminVariantDetail' });
export type AdminVariantDetail = z.infer<typeof AdminVariantDetailSchema>;

export const AdminImageSchema = z
  .object({
    id: z.uuid(),
    url: z.string(),
    altText: z.string(),
    variantId: z.uuid().nullable(),
    sortOrder: z.number().int(),
  })
  .meta({ id: 'AdminImage' });
export type AdminImage = z.infer<typeof AdminImageSchema>;

const variantFields = {
  sku: SkuSchema,
  name: z.string().trim().min(1).max(100),
  attributes: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(100)),
  priceMinor: z.number().int().min(0).max(MAX_PRICE_MINOR),
  currency: CurrencyCodeSchema,
  isActive: z.boolean(),
  sortOrder,
};

export const CreateVariantRequestSchema = z
  .object({
    ...variantFields,
    attributes: variantFields.attributes.default({}),
    currency: variantFields.currency.default('INR'),
    isActive: variantFields.isActive.default(true),
    sortOrder: sortOrder.optional(),
    /** Starting stock, recorded as a RESTOCK adjustment. */
    initialStock: z.number().int().min(0).max(MAX_STOCK_QUANTITY).default(0),
  })
  .meta({ id: 'CreateVariantRequest' });
export type CreateVariantRequest = z.infer<typeof CreateVariantRequestSchema>;

/** Stock is not editable here: use an inventory adjustment so every change is recorded. */
export const UpdateVariantRequestSchema = z
  .object(variantFields)
  .omit({ currency: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'provide at least one field' })
  .meta({ id: 'UpdateVariantRequest' });
export type UpdateVariantRequest = z.infer<typeof UpdateVariantRequestSchema>;

export const CreateImageRequestSchema = z
  .object({
    url: ImageUrlSchema,
    altText: z.string().trim().max(300).default(''),
    variantId: z.uuid().nullable().optional(),
    sortOrder: sortOrder.optional(),
  })
  .meta({ id: 'CreateImageRequest' });
export type CreateImageRequest = z.infer<typeof CreateImageRequestSchema>;

export const UpdateImageRequestSchema = z
  .object({
    url: ImageUrlSchema,
    altText: z.string().trim().max(300),
    variantId: z.uuid().nullable(),
    sortOrder,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'provide at least one field' })
  .meta({ id: 'UpdateImageRequest' });
export type UpdateImageRequest = z.infer<typeof UpdateImageRequestSchema>;

// ─── Products ───────────────────────────────────────────────────────────────

export const AdminProductSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    description: z.string(),
    status: ProductStatusSchema,
    isFeatured: z.boolean(),
    category: CategoryRefSchema,
    variants: z.array(AdminVariantSchema),
    images: z.array(AdminImageSchema),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'AdminProduct' });
export type AdminProduct = z.infer<typeof AdminProductSchema>;

export const AdminProductSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    status: ProductStatusSchema,
    isFeatured: z.boolean(),
    category: CategoryRefSchema,
    variantCount: z.number().int(),
    activeVariantCount: z.number().int(),
    totalStock: z.number().int(),
    /** The primary image, or null if there is none. */
    imageUrl: z.string().nullable(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'AdminProductSummary' });
export type AdminProductSummary = z.infer<typeof AdminProductSummarySchema>;

export const AdminProductListQuerySchema = PaginationQuerySchema.extend({
  /** Case-insensitive match on name, slug or SKU. */
  q: z.string().trim().min(1).max(200).optional(),
  status: ProductStatusSchema.optional(),
  categoryId: z.uuid().optional(),
});
export type AdminProductListQuery = z.infer<typeof AdminProductListQuerySchema>;

export const AdminProductListResponseSchema = paginatedResponseSchema(
  AdminProductSummarySchema,
).meta({ id: 'AdminProductListResponse' });
export type AdminProductListResponse = z.infer<typeof AdminProductListResponseSchema>;

export const CreateProductRequestSchema = z
  .object({
    categoryId: z.uuid(),
    name,
    /** Generated from the name when omitted. */
    slug: SlugSchema.optional(),
    description: description.default(''),
    isFeatured: z.boolean().default(false),
    variants: z.array(CreateVariantRequestSchema).min(1).max(100),
    images: z
      .array(
        CreateImageRequestSchema.omit({ variantId: true }).extend({
          /** Attach the image to the variant with this SKU from `variants`. */
          variantSku: SkuSchema.optional(),
        }),
      )
      .max(30)
      .default([]),
  })
  .superRefine((value, ctx) => {
    const skus = value.variants.map((variant) => variant.sku);
    skus.forEach((sku, index) => {
      if (skus.indexOf(sku) !== index) {
        ctx.addIssue({
          code: 'custom',
          path: ['variants', index, 'sku'],
          message: 'duplicate SKU',
        });
      }
    });
    const currencies = new Set(value.variants.map((variant) => variant.currency));
    if (currencies.size > 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants'],
        message: 'all variants must share one currency',
      });
    }
    value.images.forEach((image, index) => {
      if (image.variantSku && !skus.includes(image.variantSku)) {
        ctx.addIssue({
          code: 'custom',
          path: ['images', index, 'variantSku'],
          message: 'must match a variant SKU',
        });
      }
    });
  })
  .meta({ id: 'CreateProductRequest' });
export type CreateProductRequest = z.infer<typeof CreateProductRequestSchema>;

/** Status changes go through the status endpoint, not here. */
export const UpdateProductRequestSchema = z
  .object({ categoryId: z.uuid(), name, slug: SlugSchema, description, isFeatured: z.boolean() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'provide at least one field' })
  .meta({ id: 'UpdateProductRequest' });
export type UpdateProductRequest = z.infer<typeof UpdateProductRequestSchema>;

export const ChangeProductStatusRequestSchema = z
  .object({ status: ProductStatusSchema })
  .meta({ id: 'ChangeProductStatusRequest' });
export type ChangeProductStatusRequest = z.infer<typeof ChangeProductStatusRequestSchema>;

export const EntityIdParamSchema = z.uuid();

export const AdminCategoryListResponseSchema = z
  .object({ items: z.array(AdminCategorySchema) })
  .meta({ id: 'AdminCategoryListResponse' });
export type AdminCategoryListResponse = z.infer<typeof AdminCategoryListResponseSchema>;
