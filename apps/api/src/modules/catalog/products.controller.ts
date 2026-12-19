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
import { CatalogService } from './catalog.service.js';
import { Public } from '../identity/auth.decorators.js';

@ApiTags('catalog')
@Public()
@Controller('products')
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({
    summary: 'Search and list products',
    description:
      'Only active products are listed. Prices are integer minor units (paise for INR). ' +
      '`category` accepts an id or slug and includes subcategories.',
  })
  @ApiResponse({ status: 200, standardSchema: ProductListResponseSchema })
  @ApiErrorResponses(400, 404)
  list(
    @Query({ schema: ProductSearchQuerySchema }) query: ProductSearchQuery,
  ): Promise<ProductListResponse> {
    return this.catalog.listProducts(query);
  }

  @Get(':product')
  @ApiOperation({ summary: 'Get a product with variants, options, images and live availability' })
  @ApiParam({ name: 'product', description: 'Product id or slug' })
  @ApiResponse({ status: 200, standardSchema: ProductDetailSchema })
  @ApiErrorResponses(400, 404)
  get(@Param('product', { schema: IdOrSlugSchema }) product: string): Promise<ProductDetail> {
    return this.catalog.getProduct(product);
  }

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
