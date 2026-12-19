import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type AuditLogListResponse,
  AuditLogListResponseSchema,
  type AuditLogQuery,
  AuditLogQuerySchema,
  type CreateInventoryAdjustmentRequest,
  CreateInventoryAdjustmentRequestSchema,
  EntityIdParamSchema,
  type InventoryAdjustment,
  InventoryAdjustmentListQuerySchema,
  type InventoryAdjustmentListResponse,
  InventoryAdjustmentListResponseSchema,
  InventoryAdjustmentSchema,
  type PaginationQuery,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import type { Actor } from '../audit/actor.js';
import { AuditService } from '../audit/audit.service.js';
import { Roles } from '../identity/auth.decorators.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { CurrentActor } from './actor.decorator.js';

const id = { schema: EntityIdParamSchema };

@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin')
export class AdminOperationsController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  @Post('variants/:variantId/inventory-adjustments')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Add or remove stock',
    description: 'Applied atomically; rejected with 409 if stock would go below zero.',
  })
  @ApiResponse({ status: 201, standardSchema: InventoryAdjustmentSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  adjustInventory(
    @Param('variantId', id) variantId: string,
    @Body({ schema: CreateInventoryAdjustmentRequestSchema })
    body: CreateInventoryAdjustmentRequest,
    @CurrentActor() actor: Actor,
  ): Promise<InventoryAdjustment> {
    return this.inventory.adjust(variantId, body, actor);
  }

  @Get('variants/:variantId/inventory-adjustments')
  @ApiOperation({ summary: "A variant's stock history, newest first" })
  @ApiResponse({ status: 200, standardSchema: InventoryAdjustmentListResponseSchema })
  @ApiErrorResponses(400, 401, 403)
  listAdjustments(
    @Param('variantId', id) variantId: string,
    @Query({ schema: InventoryAdjustmentListQuerySchema }) query: PaginationQuery,
  ): Promise<InventoryAdjustmentListResponse> {
    return this.inventory.listAdjustments(variantId, query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Audit log of sensitive actions, newest first' })
  @ApiResponse({ status: 200, standardSchema: AuditLogListResponseSchema })
  @ApiErrorResponses(400, 401, 403)
  listAuditLogs(
    @Query({ schema: AuditLogQuerySchema }) query: AuditLogQuery,
  ): Promise<AuditLogListResponse> {
    return this.audit.list(query);
  }
}
