import { Injectable } from '@nestjs/common';
import type {
  CategoryTreeResponse,
  ProductDetail,
  ProductListResponse,
  ProductSearchQuery,
  ReviewListQuery,
  ReviewListResponse,
  VariantInventory,
} from '@cartizen/contracts';
import { toAvailability } from '../inventory/availability.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { ProductSearchService } from '../search/product-search.service.js';
import { CategoryService } from './category.service.js';
import { ProductService } from './product.service.js';

/**
 * Public catalogue use cases. REST controllers and (from Phase 5) MCP tools
 * both call this service, so visibility rules and response shapes are shared.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly categories: CategoryService,
    private readonly products: ProductService,
    private readonly search: ProductSearchService,
    private readonly reviews: ReviewsService,
    private readonly inventory: InventoryService,
  ) {}

  /**
   * Searches and lists publicly listable products. A category filter includes
   * all of its subcategories. Throws NOT_FOUND when the category does not exist.
   *
   * @param query - Validated search, filter, sort and pagination options.
   * @returns One page of product cards with the total match count.
   */
  async listProducts(query: ProductSearchQuery): Promise<ProductListResponse> {
    const categoryIds = query.category
      ? (await this.categories.resolve(query.category)).descendantIds
      : undefined;
    const { ids, total } = await this.search.search({ ...query, categoryIds });
    return {
      items: await this.products.getSummaries(ids),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Lists products in a category and all of its subcategories. Throws
   * NOT_FOUND when the category does not exist.
   *
   * @param categoryIdOrSlug - The category id or slug; it overrides any category in the query.
   * @param query - Search, filter, sort and pagination options.
   * @returns One page of product cards with the total match count.
   */
  async listCategoryProducts(
    categoryIdOrSlug: string,
    query: ProductSearchQuery,
  ): Promise<ProductListResponse> {
    return this.listProducts({ ...query, category: categoryIdOrSlug });
  }

  /**
   * Fetches the category tree with counts of listable products.
   *
   * @returns The root categories with their nested children.
   */
  async getCategoryTree(): Promise<CategoryTreeResponse> {
    return { items: await this.categories.getTree() };
  }

  /**
   * Fetches a listable product with variants, options, images and live
   * availability. Throws NOT_FOUND when the product is not public.
   *
   * @param idOrSlug - The product id or slug.
   * @returns The product details.
   */
  async getProduct(idOrSlug: string): Promise<ProductDetail> {
    return this.products.getDetail(idOrSlug);
  }

  /**
   * Lists approved reviews for a listable product. Throws NOT_FOUND when the
   * product is not public.
   *
   * @param idOrSlug - The product id or slug.
   * @param query - Sort and pagination options.
   * @returns One page of reviews with a rating summary.
   */
  async listProductReviews(idOrSlug: string, query: ReviewListQuery): Promise<ReviewListResponse> {
    const productId = await this.products.resolvePublicId(idOrSlug);
    return this.reviews.listApproved(productId, query);
  }

  /**
   * Fetches live availability for an active variant of a listable product.
   * Throws NOT_FOUND otherwise.
   *
   * @param variantId - The variant id.
   * @returns The variant's SKU and customer-facing availability.
   */
  async getVariantInventory(variantId: string): Promise<VariantInventory> {
    const variant = await this.products.findPublicVariant(variantId);
    const quantities = await this.inventory.getQuantities([variant.id]);
    return {
      variantId: variant.id,
      sku: variant.sku,
      ...toAvailability(quantities.get(variant.id)),
    };
  }
}
