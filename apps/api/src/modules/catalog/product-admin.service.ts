import { Injectable } from '@nestjs/common';
import {
  type AdminImage,
  type AdminProduct,
  type AdminProductListQuery,
  type AdminProductSummary,
  type AdminVariant,
  type AdminVariantDetail,
  type CreateImageRequest,
  type CreateProductRequest,
  type CreateVariantRequest,
  type Paginated,
  PRODUCT_STATUS_TRANSITIONS,
  type ProductStatus,
  type UpdateImageRequest,
  type UpdateProductRequest,
  type UpdateVariantRequest,
} from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { variantLabel } from '../audit/audit-label.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import {
  ADMIN_PRODUCT_INCLUDE,
  rethrowUniqueViolation,
  toAdminImage,
  toAdminProduct,
  toAdminVariant,
} from './admin-mappers.js';
import { CategoryService } from './category.service.js';
import { ProductService } from './product.service.js';
import { slugify, withSuffix } from './slug.js';

/** Creating a product with many variants runs many statements; allow more than the 5 s default. */
const CREATE_TIMEOUT_MS = 20_000;

/**
 * Admin writes to products, variants and images. Products are never deleted:
 * archiving replaces deletion so future orders keep their references. Every
 * write is audited in the same transaction and clears the affected caches after commit.
 */
@Injectable()
export class ProductAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly products: ProductService,
    private readonly categories: CategoryService,
  ) {}

  /**
   * Lists products in every status, most recently updated first.
   *
   * @param query - Filters (text, status, category) and pagination.
   * @returns One page of product summaries with the total count.
   */
  async list(query: AdminProductListQuery): Promise<Paginated<AdminProductSummary>> {
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { slug: { contains: query.q, mode: 'insensitive' } },
              { variants: { some: { sku: { contains: query.q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            take: 1,
            select: { url: true },
          },
          variants: {
            select: { isActive: true, inventory: { select: { availableQuantity: true } } },
          },
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
        isFeatured: row.isFeatured,
        category: row.category,
        variantCount: row.variants.length,
        activeVariantCount: row.variants.filter((variant) => variant.isActive).length,
        totalStock: row.variants.reduce(
          (sum, variant) => sum + (variant.inventory?.availableQuantity ?? 0),
          0,
        ),
        imageUrl: row.images[0]?.url ?? null,
        updatedAt: row.updatedAt.toISOString(),
      })),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Fetches a product in any status, with all variants, stock and images.
   * Throws NOT_FOUND for unknown ids.
   *
   * @param productId - The product id.
   * @returns The full admin view of the product.
   */
  async get(productId: string): Promise<AdminProduct> {
    const row = await this.prisma.product.findUnique({
      where: { id: productId },
      include: ADMIN_PRODUCT_INCLUDE,
    });
    if (!row) throw AppException.notFound('Product not found');
    return toAdminProduct(row);
  }

  /**
   * Creates a product as a DRAFT with its variants, starting stock and images,
   * all in one transaction. Throws NOT_FOUND for an unknown category and
   * CONFLICT for a taken slug or SKU.
   *
   * @param input - The validated product.
   * @param actor - The admin making the change.
   * @returns The new product.
   */
  async create(input: CreateProductRequest, actor: Actor): Promise<AdminProduct> {
    const productId = await this.prisma
      .$transaction(
        async (tx) => {
          await this.requireCategory(tx, input.categoryId);
          await this.assertSkusFree(
            tx,
            input.variants.map((variant) => variant.sku),
          );
          const slug = await this.resolveSlug(tx, input.slug, input.name);
          const product = await tx.product.create({
            data: {
              categoryId: input.categoryId,
              name: input.name,
              slug,
              description: input.description,
              isFeatured: input.isFeatured,
              status: 'DRAFT',
            },
          });

          const variantIdBySku = new Map<string, string>();
          for (const [index, variant] of input.variants.entries()) {
            const id = await this.insertVariant(tx, product.id, variant, index, actor);
            variantIdBySku.set(variant.sku, id);
          }
          if (input.images.length > 0) {
            await tx.productImage.createMany({
              data: input.images.map((image, index) => ({
                productId: product.id,
                variantId: image.variantSku ? (variantIdBySku.get(image.variantSku) ?? null) : null,
                url: image.url,
                altText: image.altText,
                sortOrder: image.sortOrder ?? index,
              })),
            });
          }

          await this.audit.record(tx, actor, {
            action: 'product.create',
            entityType: 'product',
            entityId: product.id,
            entityLabel: product.name,
            metadata: { name: product.name, slug, variantCount: input.variants.length },
          });
          return product.id;
        },
        { timeout: CREATE_TIMEOUT_MS },
      )
      .catch((error: unknown) => rethrowUniqueViolation(error, 'Slug or SKU is already in use'));
    await this.invalidate(productId);
    return this.get(productId);
  }

  /**
   * Updates a product's details. Status changes use changeStatus instead.
   * Throws NOT_FOUND for unknown products or categories and CONFLICT for a taken slug.
   *
   * @param productId - The product to change.
   * @param input - The validated fields to change.
   * @param actor - The admin making the change.
   * @returns The updated product.
   */
  async update(
    productId: string,
    input: UpdateProductRequest,
    actor: Actor,
  ): Promise<AdminProduct> {
    await this.prisma
      .$transaction(async (tx) => {
        const existing = await this.requireProduct(tx, productId);
        if (input.categoryId) await this.requireCategory(tx, input.categoryId);
        if (input.slug && input.slug !== existing.slug) await this.assertSlugFree(tx, input.slug);
        await tx.product.update({ where: { id: productId }, data: input });
        await this.audit.record(tx, actor, {
          action: 'product.update',
          entityType: 'product',
          entityId: productId,
          entityLabel: input.name ?? existing.name,
          metadata: { fields: Object.keys(input) },
        });
      })
      .catch((error: unknown) => rethrowUniqueViolation(error, 'Slug is already in use'));
    await this.invalidate(productId);
    return this.get(productId);
  }

  /**
   * Moves a product between DRAFT, ACTIVE and ARCHIVED. Publishing requires at
   * least one active variant. Setting the current status again is a no-op.
   * Throws CONFLICT for transitions that are not allowed and NOT_FOUND for unknown ids.
   *
   * @param productId - The product.
   * @param status - The target status.
   * @param actor - The admin making the change.
   * @returns The product after the change.
   */
  async changeStatus(
    productId: string,
    status: ProductStatus,
    actor: Actor,
  ): Promise<AdminProduct> {
    const changed = await this.prisma.$transaction(async (tx) => {
      // Lock the row so two concurrent transitions can't both validate against the old status.
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId}::uuid FOR UPDATE`;
      const product = await this.requireProduct(tx, productId);
      if (product.status === status) return false;
      if (!PRODUCT_STATUS_TRANSITIONS[product.status].includes(status)) {
        throw AppException.conflict(`Cannot change status from ${product.status} to ${status}`);
      }
      if (status === 'ACTIVE') {
        const activeVariants = await tx.productVariant.count({
          where: { productId, isActive: true },
        });
        if (activeVariants === 0) {
          throw AppException.conflict('Add or activate at least one variant before publishing');
        }
      }
      await tx.product.update({ where: { id: productId }, data: { status } });
      await this.audit.record(tx, actor, {
        action: 'product.status_change',
        entityType: 'product',
        entityId: productId,
        entityLabel: product.name,
        metadata: { from: product.status, to: status },
      });
      return true;
    });
    if (changed) await this.invalidate(productId);
    return this.get(productId);
  }

  /**
   * Fetches one variant with its stock and product. Throws NOT_FOUND for unknown ids.
   *
   * @param variantId - The variant.
   * @returns The variant and the product it belongs to.
   */
  async getVariantDetail(variantId: string): Promise<AdminVariantDetail> {
    const row = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        inventory: true,
        product: { select: { id: true, name: true, slug: true, status: true } },
      },
    });
    if (!row) throw AppException.notFound('Variant not found');
    return { ...toAdminVariant(row), product: row.product };
  }

  /**
   * Adds a variant with its starting stock. Its currency must match the
   * product's other variants. Throws NOT_FOUND for unknown products and
   * CONFLICT for a taken SKU or a mismatched currency.
   *
   * @param productId - The product.
   * @param input - The validated variant.
   * @param actor - The admin making the change.
   * @returns The new variant.
   */
  async addVariant(
    productId: string,
    input: CreateVariantRequest,
    actor: Actor,
  ): Promise<AdminVariant> {
    const variantId = await this.prisma
      .$transaction(async (tx) => {
        const product = await this.requireProduct(tx, productId);
        await this.assertSkusFree(tx, [input.sku]);
        const other = await tx.productVariant.findFirst({
          where: { productId },
          select: { currency: true },
        });
        if (other && other.currency !== input.currency) {
          throw AppException.conflict(`All variants of a product must use ${other.currency}`, [
            { path: 'currency', message: `must be ${other.currency}` },
          ]);
        }
        const count = await tx.productVariant.count({ where: { productId } });
        const id = await this.insertVariant(tx, productId, input, count, actor);
        await this.audit.record(tx, actor, {
          action: 'variant.create',
          entityType: 'variant',
          entityId: id,
          entityLabel: variantLabel(product.name, input.name, input.sku),
          metadata: { productId, sku: input.sku, priceMinor: input.priceMinor },
        });
        return id;
      })
      .catch((error: unknown) => rethrowUniqueViolation(error, 'SKU is already in use'));
    await this.invalidate(productId);
    return this.getVariant(variantId);
  }

  /**
   * Updates a variant. Stock is changed with an inventory adjustment, never here.
   * Throws NOT_FOUND for unknown variants and CONFLICT for a taken SKU.
   *
   * @param variantId - The variant.
   * @param input - The validated fields to change.
   * @param actor - The admin making the change.
   * @returns The updated variant.
   */
  async updateVariant(
    variantId: string,
    input: UpdateVariantRequest,
    actor: Actor,
  ): Promise<AdminVariant> {
    const productId = await this.prisma
      .$transaction(async (tx) => {
        const existing = await tx.productVariant.findUnique({
          where: { id: variantId },
          include: { product: { select: { name: true } } },
        });
        if (!existing) throw AppException.notFound('Variant not found');
        if (input.sku && input.sku !== existing.sku) await this.assertSkusFree(tx, [input.sku]);
        await tx.productVariant.update({ where: { id: variantId }, data: input });
        await this.audit.record(tx, actor, {
          action: 'variant.update',
          entityType: 'variant',
          entityId: variantId,
          entityLabel: variantLabel(
            existing.product.name,
            input.name ?? existing.name,
            input.sku ?? existing.sku,
          ),
          metadata: {
            productId: existing.productId,
            fields: Object.keys(input),
            ...(input.priceMinor !== undefined && input.priceMinor !== existing.priceMinor
              ? { priceMinor: { from: existing.priceMinor, to: input.priceMinor } }
              : {}),
            ...(input.isActive !== undefined && input.isActive !== existing.isActive
              ? { isActive: input.isActive }
              : {}),
          },
        });
        return existing.productId;
      })
      .catch((error: unknown) => rethrowUniqueViolation(error, 'SKU is already in use'));
    await this.invalidate(productId);
    return this.getVariant(variantId);
  }

  /**
   * Adds an image by URL. A variantId must belong to the same product.
   * Throws NOT_FOUND for unknown products and VALIDATION_FAILED for a foreign variant.
   *
   * @param productId - The product.
   * @param input - The validated image.
   * @param actor - The admin making the change.
   * @returns The new image.
   */
  async addImage(productId: string, input: CreateImageRequest, actor: Actor): Promise<AdminImage> {
    const image = await this.prisma.$transaction(async (tx) => {
      const product = await this.requireProduct(tx, productId);
      if (input.variantId) await this.assertVariantOf(tx, productId, input.variantId);
      const count = await tx.productImage.count({ where: { productId } });
      const created = await tx.productImage.create({
        data: {
          productId,
          url: input.url,
          altText: input.altText,
          variantId: input.variantId ?? null,
          sortOrder: input.sortOrder ?? count,
        },
      });
      await this.audit.record(tx, actor, {
        action: 'image.create',
        entityType: 'image',
        entityId: created.id,
        entityLabel: product.name,
        metadata: { productId },
      });
      return created;
    });
    await this.invalidate(productId);
    return toAdminImage(image);
  }

  /**
   * Updates an image. A variantId must belong to the image's product.
   * Throws NOT_FOUND for unknown images and VALIDATION_FAILED for a foreign variant.
   *
   * @param imageId - The image.
   * @param input - The validated fields to change.
   * @param actor - The admin making the change.
   * @returns The updated image.
   */
  async updateImage(imageId: string, input: UpdateImageRequest, actor: Actor): Promise<AdminImage> {
    const image = await this.prisma.$transaction(async (tx) => {
      const existing = await this.requireImage(tx, imageId);
      if (input.variantId) await this.assertVariantOf(tx, existing.productId, input.variantId);
      const updated = await tx.productImage.update({ where: { id: imageId }, data: input });
      await this.audit.record(tx, actor, {
        action: 'image.update',
        entityType: 'image',
        entityId: imageId,
        entityLabel: existing.product.name,
        metadata: { productId: existing.productId, fields: Object.keys(input) },
      });
      return updated;
    });
    await this.invalidate(image.productId);
    return toAdminImage(image);
  }

  /**
   * Deletes an image. Throws NOT_FOUND for unknown images.
   *
   * @param imageId - The image.
   * @param actor - The admin making the change.
   * @returns Resolves once the image is deleted.
   */
  async deleteImage(imageId: string, actor: Actor): Promise<void> {
    const productId = await this.prisma.$transaction(async (tx) => {
      const existing = await this.requireImage(tx, imageId);
      await tx.productImage.delete({ where: { id: imageId } });
      await this.audit.record(tx, actor, {
        action: 'image.delete',
        entityType: 'image',
        entityId: imageId,
        entityLabel: existing.product.name,
        metadata: { productId: existing.productId, url: existing.url },
      });
      return existing.productId;
    });
    await this.invalidate(productId);
  }

  /**
   * Fetches one variant in its admin shape.
   *
   * @param variantId - The variant.
   * @returns The variant with its current stock.
   */
  private async getVariant(variantId: string): Promise<AdminVariant> {
    const row = await this.prisma.productVariant.findUniqueOrThrow({
      where: { id: variantId },
      include: { inventory: true },
    });
    return toAdminVariant(row);
  }

  /**
   * Inserts a variant and its inventory row inside the caller's transaction.
   *
   * @param tx - The open transaction.
   * @param productId - The product.
   * @param input - The validated variant.
   * @param position - Default sort order when none is given.
   * @param actor - The admin making the change (recorded on the starting stock).
   * @returns The new variant's id.
   */
  private async insertVariant(
    tx: Prisma.TransactionClient,
    productId: string,
    input: CreateVariantRequest,
    position: number,
    actor: Actor,
  ): Promise<string> {
    const variant = await tx.productVariant.create({
      data: {
        productId,
        sku: input.sku,
        name: input.name,
        attributes: input.attributes,
        priceMinor: input.priceMinor,
        currency: input.currency,
        isActive: input.isActive,
        sortOrder: input.sortOrder ?? position,
      },
    });
    await this.inventory.initialize(tx, variant.id, input.initialStock, actor);
    return variant.id;
  }

  /**
   * Clears the cached product and category tree (which holds product counts).
   *
   * @param productId - The product that changed.
   * @returns Resolves once both cache entries are gone.
   */
  private async invalidate(productId: string): Promise<void> {
    await Promise.all([this.products.invalidate(productId), this.categories.invalidate()]);
  }

  /**
   * Loads a product's basics, or throws NOT_FOUND.
   *
   * @param tx - The open transaction.
   * @param productId - The product id.
   * @returns The product's id, name, slug and status.
   */
  private async requireProduct(
    tx: Prisma.TransactionClient,
    productId: string,
  ): Promise<{ id: string; name: string; slug: string; status: ProductStatus }> {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!product) throw AppException.notFound('Product not found');
    return product;
  }

  /**
   * Loads an image's product and URL, or throws NOT_FOUND.
   *
   * @param tx - The open transaction.
   * @param imageId - The image id.
   * @returns The image's URL, product id and product name.
   */
  private async requireImage(
    tx: Prisma.TransactionClient,
    imageId: string,
  ): Promise<{ productId: string; url: string; product: { name: string } }> {
    const image = await tx.productImage.findUnique({
      where: { id: imageId },
      select: { productId: true, url: true, product: { select: { name: true } } },
    });
    if (!image) throw AppException.notFound('Image not found');
    return image;
  }

  /**
   * Throws NOT_FOUND when the category does not exist.
   *
   * @param tx - The open transaction.
   * @param categoryId - The category id.
   * @returns Resolves when the category exists.
   */
  private async requireCategory(tx: Prisma.TransactionClient, categoryId: string): Promise<void> {
    if ((await tx.category.count({ where: { id: categoryId } })) === 0) {
      throw AppException.notFound('Category not found');
    }
  }

  /**
   * Throws VALIDATION_FAILED unless the variant belongs to the product.
   *
   * @param tx - The open transaction.
   * @param productId - The product.
   * @param variantId - The variant to check.
   * @returns Resolves when the variant belongs to the product.
   */
  private async assertVariantOf(
    tx: Prisma.TransactionClient,
    productId: string,
    variantId: string,
  ): Promise<void> {
    if ((await tx.productVariant.count({ where: { id: variantId, productId } })) === 0) {
      throw AppException.validation([
        { path: 'variantId', message: 'must be a variant of this product' },
      ]);
    }
  }

  /**
   * Throws CONFLICT listing every SKU that is already in use.
   *
   * @param tx - The open transaction.
   * @param skus - The SKUs to check.
   * @returns Resolves when all SKUs are free.
   */
  private async assertSkusFree(tx: Prisma.TransactionClient, skus: string[]): Promise<void> {
    const taken = await tx.productVariant.findMany({
      where: { sku: { in: skus } },
      select: { sku: true },
    });
    if (taken.length > 0) {
      throw AppException.conflict(
        'SKU is already in use',
        taken.map((row) => ({ path: 'sku', message: `${row.sku} is taken` })),
      );
    }
  }

  /**
   * Uses the requested slug (CONFLICT if taken) or derives a free one from the name.
   *
   * @param tx - The open transaction.
   * @param requested - The slug the admin asked for, if any.
   * @param name - The name to derive a slug from.
   * @returns A slug that is free right now.
   */
  private async resolveSlug(
    tx: Prisma.TransactionClient,
    requested: string | undefined,
    name: string,
  ): Promise<string> {
    if (requested) {
      await this.assertSlugFree(tx, requested);
      return requested;
    }
    const base = slugify(name);
    return (await tx.product.count({ where: { slug: base } })) === 0 ? base : withSuffix(base);
  }

  /**
   * Throws CONFLICT when another product already uses the slug.
   *
   * @param tx - The open transaction.
   * @param slug - The slug to check.
   * @returns Resolves when the slug is free.
   */
  private async assertSlugFree(tx: Prisma.TransactionClient, slug: string): Promise<void> {
    if ((await tx.product.count({ where: { slug } })) > 0) {
      throw AppException.conflict('Slug is already in use', [{ path: 'slug', message: 'taken' }]);
    }
  }
}
