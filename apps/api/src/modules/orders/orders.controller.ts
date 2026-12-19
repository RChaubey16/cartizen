import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelOrderRequest,
  CancelOrderRequestSchema,
  type Order,
  OrderIdParamSchema,
  type OrderListQuery,
  OrderListQuerySchema,
  type OrderListResponse,
  OrderListResponseSchema,
  OrderSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import type { AuthContext } from '../identity/auth-context.js';
import { CurrentAuth } from '../identity/auth.decorators.js';
import { OrderService } from './order.service.js';

const orderId = { schema: OrderIdParamSchema };

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrderService) {}

  /**
   * GET /orders: lists the caller's own orders, newest first.
   *
   * @param auth - The signed-in customer.
   * @param query - Optional status filter and pagination.
   * @returns One page of order summaries.
   */
  @Get()
  @ApiOperation({ summary: 'Your orders, newest first' })
  @ApiResponse({ status: 200, standardSchema: OrderListResponseSchema })
  @ApiErrorResponses(400, 401)
  list(
    @CurrentAuth() auth: AuthContext,
    @Query({ schema: OrderListQuerySchema }) query: OrderListQuery,
  ): Promise<OrderListResponse> {
    return this.orders.listForCustomer(auth.userId, query);
  }

  /**
   * GET /orders/:orderId: returns one of the caller's orders.
   *
   * @param auth - The signed-in customer.
   * @param id - The order id from the path.
   * @returns The order with items, totals, address and status history.
   */
  @Get(':orderId')
  @ApiOperation({ summary: 'One of your orders' })
  @ApiResponse({ status: 200, standardSchema: OrderSchema })
  @ApiErrorResponses(400, 401, 404)
  get(@CurrentAuth() auth: AuthContext, @Param('orderId', orderId) id: string): Promise<Order> {
    return this.orders.getForCustomer(auth.userId, id);
  }

  /**
   * POST /orders/:orderId/cancel: cancels one of the caller's unpaid orders and
   * puts its stock back.
   *
   * @param auth - The signed-in customer.
   * @param id - The order id from the path.
   * @param body - An optional reason.
   * @returns The cancelled order.
   */
  @Post(':orderId/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancel an unpaid order',
    description: 'Paid orders cannot be cancelled here.',
  })
  @ApiResponse({ status: 200, standardSchema: OrderSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', orderId) id: string,
    @Body({ schema: CancelOrderRequestSchema }) body: CancelOrderRequest,
  ): Promise<Order> {
    return this.orders.cancelForCustomer(auth.userId, id, body.reason);
  }
}
