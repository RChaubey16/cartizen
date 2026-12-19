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

  async listCategoryProducts(
    categoryIdOrSlug: string,
    query: ProductSearchQuery,
  ): Promise<ProductListResponse> {
    return this.listProducts({ ...query, category: categoryIdOrSlug });
  }

  async getCategoryTree(): Promise<CategoryTreeResponse> {
    return { items: await this.categories.getTree() };
  }

  async getProduct(idOrSlug: string): Promise<ProductDetail> {
    return this.products.getDetail(idOrSlug);
  }

  async listProductReviews(idOrSlug: string, query: ReviewListQuery): Promise<ReviewListResponse> {
    const productId = await this.products.resolvePublicId(idOrSlug);
    return this.reviews.listApproved(productId, query);
  }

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
