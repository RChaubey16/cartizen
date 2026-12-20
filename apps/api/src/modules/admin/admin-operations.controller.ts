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
import { CurrentActor } from '../identity/actor.decorator.js';

const id = { schema: EntityIdParamSchema };

@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin')
export class AdminOperationsController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  /**
   * POST /admin/variants/:variantId/inventory-adjustments: adds or removes stock
   * atomically. Answers 409 when stock would go below zero.
   *
   * @param variantId - The variant id from the path.
   * @param body - The signed change, reason and optional note.
   * @param actor - The admin, recorded on the adjustment and in the audit log.
   * @returns The recorded adjustment.
   */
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

  /**
   * GET /admin/variants/:variantId/inventory-adjustments: returns a variant's stock
   * history, newest first.
   *
   * @param variantId - The variant id from the path.
   * @param query - Pagination.
   * @returns One page of adjustments.
   */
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

  /**
   * GET /admin/audit-logs: lists audit entries, newest first.
   *
   * @param query - Entity and actor filters, and pagination.
   * @returns One page of audit entries.
   */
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
