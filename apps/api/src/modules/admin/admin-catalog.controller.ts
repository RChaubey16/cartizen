import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type AdminCategory,
  type AdminCategoryListResponse,
  AdminCategoryListResponseSchema,
  AdminCategorySchema,
  type AdminImage,
  AdminImageSchema,
  type AdminProduct,
  type AdminProductListQuery,
  AdminProductListQuerySchema,
  type AdminProductListResponse,
  AdminProductListResponseSchema,
  AdminProductSchema,
  type AdminVariant,
  type AdminVariantDetail,
  AdminVariantDetailSchema,
  AdminVariantSchema,
  type ChangeProductStatusRequest,
  ChangeProductStatusRequestSchema,
  type CreateCategoryRequest,
  CreateCategoryRequestSchema,
  type CreateImageRequest,
  CreateImageRequestSchema,
  type CreateProductRequest,
  CreateProductRequestSchema,
  type CreateVariantRequest,
  CreateVariantRequestSchema,
  EntityIdParamSchema,
  type UpdateCategoryRequest,
  UpdateCategoryRequestSchema,
  type UpdateImageRequest,
  UpdateImageRequestSchema,
  type UpdateProductRequest,
  UpdateProductRequestSchema,
  type UpdateVariantRequest,
  UpdateVariantRequestSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import type { Actor } from '../audit/actor.js';
import { CategoryAdminService } from '../catalog/category-admin.service.js';
import { ProductAdminService } from '../catalog/product-admin.service.js';
import { Roles } from '../identity/auth.decorators.js';
import { CurrentActor } from '../identity/actor.decorator.js';

const id = { schema: EntityIdParamSchema };

@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin')
export class AdminCatalogController {
  constructor(
    private readonly categories: CategoryAdminService,
    private readonly products: ProductAdminService,
  ) {}

  // ─── Categories ───────────────────────────────────────────────────────────

  /**
   * GET /admin/categories: lists every category flat, including empty ones.
   *
   * @returns All categories.
   */
  @Get('categories')
  @ApiOperation({ summary: 'All categories as a flat list, including empty ones' })
  @ApiResponse({ status: 200, standardSchema: AdminCategoryListResponseSchema })
  @ApiErrorResponses(401, 403)
  async listCategories(): Promise<AdminCategoryListResponse> {
    return { items: await this.categories.list() };
  }

  /**
   * POST /admin/categories: creates a category.
   *
   * @param body - The validated category.
   * @param actor - The admin, for the audit log.
   * @returns The new category.
   */
  @Post('categories')
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a category' })
  @ApiResponse({ status: 201, standardSchema: AdminCategorySchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  createCategory(
    @Body({ schema: CreateCategoryRequestSchema }) body: CreateCategoryRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminCategory> {
    return this.categories.create(body, actor);
  }

  /**
   * PATCH /admin/categories/:categoryId: updates or moves a category.
   *
   * @param categoryId - The category id from the path.
   * @param body - The validated fields to change.
   * @param actor - The admin, for the audit log.
   * @returns The updated category.
   */
  @Patch('categories/:categoryId')
  @ApiOperation({ summary: 'Update or move a category' })
  @ApiResponse({ status: 200, standardSchema: AdminCategorySchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  updateCategory(
    @Param('categoryId', id) categoryId: string,
    @Body({ schema: UpdateCategoryRequestSchema }) body: UpdateCategoryRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminCategory> {
    return this.categories.update(categoryId, body, actor);
  }

  /**
   * DELETE /admin/categories/:categoryId: deletes an empty category.
   *
   * @param categoryId - The category id from the path.
   * @param actor - The admin, for the audit log.
   * @returns Resolves once the category is deleted.
   */
  @Delete('categories/:categoryId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an empty category' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  deleteCategory(
    @Param('categoryId', id) categoryId: string,
    @CurrentActor() actor: Actor,
  ): Promise<void> {
    return this.categories.delete(categoryId, actor);
  }

  // ─── Products ─────────────────────────────────────────────────────────────

  /**
   * GET /admin/products: lists products in every status, with search and filters.
   *
   * @param query - Text, status and category filters, and pagination.
   * @returns One page of product summaries.
   */
  @Get('products')
  @ApiOperation({ summary: 'Products in every status, most recently updated first' })
  @ApiResponse({ status: 200, standardSchema: AdminProductListResponseSchema })
  @ApiErrorResponses(400, 401, 403)
  listProducts(
    @Query({ schema: AdminProductListQuerySchema }) query: AdminProductListQuery,
  ): Promise<AdminProductListResponse> {
    return this.products.list(query);
  }

  /**
   * POST /admin/products: creates a DRAFT product with its variants, starting stock
   * and images.
   *
   * @param body - The validated product.
   * @param actor - The admin, for the audit log.
   * @returns The new product.
   */
  @Post('products')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Create a product (as DRAFT) with variants, starting stock and images',
  })
  @ApiResponse({ status: 201, standardSchema: AdminProductSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  createProduct(
    @Body({ schema: CreateProductRequestSchema }) body: CreateProductRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminProduct> {
    return this.products.create(body, actor);
  }

  /**
   * GET /admin/products/:productId: returns a product in any status, with all
   * variants, stock and images.
   *
   * @param productId - The product id from the path.
   * @returns The full admin view of the product.
   */
  @Get('products/:productId')
  @ApiOperation({ summary: 'A product in any status, with variants, stock and images' })
  @ApiResponse({ status: 200, standardSchema: AdminProductSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  getProduct(@Param('productId', id) productId: string): Promise<AdminProduct> {
    return this.products.get(productId);
  }

  /**
   * PATCH /admin/products/:productId: updates product details (not its status).
   *
   * @param productId - The product id from the path.
   * @param body - The validated fields to change.
   * @param actor - The admin, for the audit log.
   * @returns The updated product.
   */
  @Patch('products/:productId')
  @ApiOperation({ summary: 'Update product details' })
  @ApiResponse({ status: 200, standardSchema: AdminProductSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  updateProduct(
    @Param('productId', id) productId: string,
    @Body({ schema: UpdateProductRequestSchema }) body: UpdateProductRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminProduct> {
    return this.products.update(productId, body, actor);
  }

  /**
   * POST /admin/products/:productId/status: publishes, unpublishes or archives a product.
   *
   * @param productId - The product id from the path.
   * @param body - The target status.
   * @param actor - The admin, for the audit log.
   * @returns The product after the change.
   */
  @Post('products/:productId/status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Publish, unpublish or archive a product',
    description:
      'Allowed: DRAFT → ACTIVE | ARCHIVED, ACTIVE → DRAFT | ARCHIVED, ARCHIVED → DRAFT. Publishing needs an active variant.',
  })
  @ApiResponse({ status: 200, standardSchema: AdminProductSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  changeStatus(
    @Param('productId', id) productId: string,
    @Body({ schema: ChangeProductStatusRequestSchema }) body: ChangeProductStatusRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminProduct> {
    return this.products.changeStatus(productId, body.status, actor);
  }

  // ─── Variants ─────────────────────────────────────────────────────────────

  /**
   * POST /admin/products/:productId/variants: adds a variant with starting stock.
   *
   * @param productId - The product id from the path.
   * @param body - The validated variant.
   * @param actor - The admin, for the audit log.
   * @returns The new variant.
   */
  @Post('products/:productId/variants')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a variant with starting stock' })
  @ApiResponse({ status: 201, standardSchema: AdminVariantSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  addVariant(
    @Param('productId', id) productId: string,
    @Body({ schema: CreateVariantRequestSchema }) body: CreateVariantRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminVariant> {
    return this.products.addVariant(productId, body, actor);
  }

  /**
   * GET /admin/variants/:variantId: returns a variant with its stock and product.
   *
   * @param variantId - The variant id from the path.
   * @returns The variant and the product it belongs to.
   */
  @Get('variants/:variantId')
  @ApiOperation({ summary: 'A variant with its stock and product' })
  @ApiResponse({ status: 200, standardSchema: AdminVariantDetailSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  getVariant(@Param('variantId', id) variantId: string): Promise<AdminVariantDetail> {
    return this.products.getVariantDetail(variantId);
  }

  /**
   * PATCH /admin/variants/:variantId: updates a variant's details, price or active flag.
   *
   * @param variantId - The variant id from the path.
   * @param body - The validated fields to change.
   * @param actor - The admin, for the audit log.
   * @returns The updated variant.
   */
  @Patch('variants/:variantId')
  @ApiOperation({
    summary: 'Update a variant',
    description: 'Set isActive: false to retire it. Change stock with an inventory adjustment.',
  })
  @ApiResponse({ status: 200, standardSchema: AdminVariantSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  updateVariant(
    @Param('variantId', id) variantId: string,
    @Body({ schema: UpdateVariantRequestSchema }) body: UpdateVariantRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminVariant> {
    return this.products.updateVariant(variantId, body, actor);
  }

  // ─── Images ───────────────────────────────────────────────────────────────

  /**
   * POST /admin/products/:productId/images: adds an image by https URL.
   *
   * @param productId - The product id from the path.
   * @param body - The validated image.
   * @param actor - The admin, for the audit log.
   * @returns The new image.
   */
  @Post('products/:productId/images')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add an image by https URL' })
  @ApiResponse({ status: 201, standardSchema: AdminImageSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  addImage(
    @Param('productId', id) productId: string,
    @Body({ schema: CreateImageRequestSchema }) body: CreateImageRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminImage> {
    return this.products.addImage(productId, body, actor);
  }

  /**
   * PATCH /admin/images/:imageId: updates an image.
   *
   * @param imageId - The image id from the path.
   * @param body - The validated fields to change.
   * @param actor - The admin, for the audit log.
   * @returns The updated image.
   */
  @Patch('images/:imageId')
  @ApiOperation({ summary: 'Update an image' })
  @ApiResponse({ status: 200, standardSchema: AdminImageSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  updateImage(
    @Param('imageId', id) imageId: string,
    @Body({ schema: UpdateImageRequestSchema }) body: UpdateImageRequest,
    @CurrentActor() actor: Actor,
  ): Promise<AdminImage> {
    return this.products.updateImage(imageId, body, actor);
  }

  /**
   * DELETE /admin/images/:imageId: deletes an image.
   *
   * @param imageId - The image id from the path.
   * @param actor - The admin, for the audit log.
   * @returns Resolves once the image is deleted.
   */
  @Delete('images/:imageId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an image' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 401, 403, 404)
  deleteImage(@Param('imageId', id) imageId: string, @CurrentActor() actor: Actor): Promise<void> {
    return this.products.deleteImage(imageId, actor);
  }
}
