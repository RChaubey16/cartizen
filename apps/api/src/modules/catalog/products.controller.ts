import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  IdOrSlugSchema,
  type ProductDetail,
  ProductDetailSchema,
  type ProductListResponse,
  ProductListResponseSchema,
  type ProductSearchQuery,
  ProductSearchQuerySchema,
  type ReviewListQuery,
  ReviewListQuerySchema,
  type ReviewListResponse,
  ReviewListResponseSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import { CatalogService } from './catalog.service.js';
import { Public } from '../identity/auth.decorators.js';

@ApiTags('catalog')
@Public()
@Controller('products')
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  /**
   * GET /products: searches and lists listable products.
   *
   * @param query - Text, category, price and stock filters, sort and pagination.
   * @returns One page of product summaries with the total count.
   */
  @Get()
  // Search is the most expensive public read. Generous, because shoppers behind one
  // network address share it.
  @RateLimit({ name: 'catalog-ip', by: 'ip', limit: 600, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Search and list products',
    description:
      'Only active products are listed. Prices are integer minor units (paise for INR). ' +
      '`category` accepts an id or slug and includes subcategories.',
  })
  @ApiResponse({ status: 200, standardSchema: ProductListResponseSchema })
  @ApiErrorResponses(400, 404, 429)
  list(
    @Query({ schema: ProductSearchQuerySchema }) query: ProductSearchQuery,
  ): Promise<ProductListResponse> {
    return this.catalog.listProducts(query);
  }

  /**
   * GET /products/:product: returns one listable product with variants, options,
   * images and live availability. Throws NOT_FOUND for unknown or unlisted products.
   *
   * @param product - The product id or slug from the path.
   * @returns The product detail.
   */
  @Get(':product')
  @ApiOperation({ summary: 'Get a product with variants, options, images and live availability' })
  @ApiParam({ name: 'product', description: 'Product id or slug' })
  @ApiResponse({ status: 200, standardSchema: ProductDetailSchema })
  @ApiErrorResponses(400, 404)
  get(@Param('product', { schema: IdOrSlugSchema }) product: string): Promise<ProductDetail> {
    return this.catalog.getProduct(product);
  }

  /**
   * GET /products/:product/reviews: lists a product's approved reviews with a rating
   * summary. Throws NOT_FOUND for unknown or unlisted products.
   *
   * @param product - The product id or slug from the path.
   * @param query - Sort and pagination.
   * @returns One page of reviews plus the rating summary.
   */
  @Get(':product/reviews')
  @ApiOperation({ summary: 'List approved reviews for a product, with a rating summary' })
  @ApiParam({ name: 'product', description: 'Product id or slug' })
  @ApiResponse({ status: 200, standardSchema: ReviewListResponseSchema })
  @ApiErrorResponses(400, 404)
  reviews(
    @Param('product', { schema: IdOrSlugSchema }) product: string,
    @Query({ schema: ReviewListQuerySchema }) query: ReviewListQuery,
  ): Promise<ReviewListResponse> {
    return this.catalog.listProductReviews(product, query);
  }
}
