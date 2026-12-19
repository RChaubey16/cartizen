import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type CategoryTreeResponse,
  CategoryTreeResponseSchema,
  IdOrSlugSchema,
  type ProductListResponse,
  ProductListResponseSchema,
  type ProductSearchQuery,
  ProductSearchQuerySchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { CatalogService } from './catalog.service.js';
import { Public } from '../identity/auth.decorators.js';

@ApiTags('catalog')
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({ summary: 'Category tree with product counts' })
  @ApiResponse({ status: 200, standardSchema: CategoryTreeResponseSchema })
  tree(): Promise<CategoryTreeResponse> {
    return this.catalog.getCategoryTree();
  }

  @Get(':category/products')
  @ApiOperation({
    summary: 'List products in a category and its subcategories',
    description: 'Accepts the same filters as GET /products; the path category takes precedence.',
  })
  @ApiParam({ name: 'category', description: 'Category id or slug' })
  @ApiResponse({ status: 200, standardSchema: ProductListResponseSchema })
  @ApiErrorResponses(400, 404)
  products(
    @Param('category', { schema: IdOrSlugSchema }) category: string,
    @Query({ schema: ProductSearchQuerySchema }) query: ProductSearchQuery,
  ): Promise<ProductListResponse> {
    return this.catalog.listCategoryProducts(category, query);
  }
}
