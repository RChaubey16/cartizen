import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type AdminOrder,
  type AdminOrderListQuery,
  AdminOrderListQuerySchema,
  type AdminOrderPaymentResponse,
  AdminOrderPaymentResponseSchema,
  type AdminOrderListResponse,
  AdminOrderListResponseSchema,
  AdminOrderSchema,
  type AdminOrderStatusUpdate,
  AdminOrderStatusUpdateSchema,
  OrderIdParamSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import type { Actor } from '../audit/actor.js';
import { Roles } from '../identity/auth.decorators.js';
import { OrderService } from '../orders/order.service.js';
import { PaymentService } from '../payments/payment.service.js';
import { CurrentActor } from '../identity/actor.decorator.js';

const orderId = { schema: OrderIdParamSchema };

@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(
    private readonly orders: OrderService,
    private readonly payments: PaymentService,
  ) {}

  /**
   * GET /admin/orders: lists all orders, newest first.
   *
   * @param query - Status filter, order number or email search, and pagination.
   * @returns One page of orders with their customers.
   */
  @Get()
  @ApiOperation({ summary: 'All orders, newest first' })
  @ApiResponse({ status: 200, standardSchema: AdminOrderListResponseSchema })
  @ApiErrorResponses(400, 401, 403)
  list(
    @Query({ schema: AdminOrderListQuerySchema }) query: AdminOrderListQuery,
  ): Promise<AdminOrderListResponse> {
    return this.orders.listForAdmin(query);
  }

  /**
   * GET /admin/orders/:orderId: returns any order with its customer and history.
   *
   * @param id - The order id from the path.
   * @returns The admin view of the order.
   */
  @Get(':orderId')
  @ApiOperation({ summary: 'An order, with customer and status history' })
  @ApiResponse({ status: 200, standardSchema: AdminOrderSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  get(@Param('orderId', orderId) id: string): Promise<AdminOrder> {
    return this.orders.getForAdmin(id);
  }

  /**
   * GET /admin/orders/:orderId/payment: returns an order's payment with the provider's ids.
   *
   * @param id - The order id from the path.
   * @returns The payment, or null when paying hasn't started.
   */
  @Get(':orderId/payment')
  @ApiOperation({ summary: "An order's payment, with the Razorpay ids" })
  @ApiResponse({ status: 200, standardSchema: AdminOrderPaymentResponseSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  getPayment(@Param('orderId', orderId) id: string): Promise<AdminOrderPaymentResponse> {
    return this.payments.getForAdmin(id);
  }

  /**
   * POST /admin/orders/:orderId/status: fulfils a paid order or cancels an unpaid one.
   *
   * @param id - The order id from the path.
   * @param body - The target status and an optional reason.
   * @param actor - The admin, for the order history and audit log.
   * @returns The order after the change.
   */
  @Post(':orderId/status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Fulfil or cancel an order',
    description: 'FULFILLED needs a paid order; CANCELLED needs an unpaid one and restocks it.',
  })
  @ApiResponse({ status: 200, standardSchema: AdminOrderSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  updateStatus(
    @Param('orderId', orderId) id: string,
    @Body({ schema: AdminOrderStatusUpdateSchema }) body: AdminOrderStatusUpdate,
    @CurrentActor() actor: Actor,
  ): Promise<AdminOrder> {
    return this.orders.updateStatusForAdmin(id, body.status, actor, body.reason);
  }
}
