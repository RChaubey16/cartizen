import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type VariantInventory,
  VariantIdParamSchema,
  VariantInventorySchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { CatalogService } from './catalog.service.js';
import { Public } from '../identity/auth.decorators.js';

@ApiTags('catalog')
@Public()
@Controller('variants')
export class VariantsController {
  constructor(private readonly catalog: CatalogService) {}

  /**
   * GET /variants/:variantId/inventory: returns live availability for one variant.
   * Exact quantities are shown only when stock is low. Throws NOT_FOUND for unknown
   * or unlisted variants.
   *
   * @param variantId - The variant id from the path.
   * @returns The variant's availability.
   */
  @Get(':variantId/inventory')
  @ApiOperation({
    summary: 'Live availability for a variant',
    description: 'Exact quantities are only shown when stock is low.',
  })
  @ApiParam({ name: 'variantId', description: 'Variant id (UUID)' })
  @ApiResponse({ status: 200, standardSchema: VariantInventorySchema })
  @ApiErrorResponses(400, 404)
  inventory(
    @Param('variantId', { schema: VariantIdParamSchema }) variantId: string,
  ): Promise<VariantInventory> {
    return this.catalog.getVariantInventory(variantId);
  }
}
