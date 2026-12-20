import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type AgentCheckout,
  AgentCheckoutIdParamSchema,
  type AgentCheckoutListQuery,
  AgentCheckoutListQuerySchema,
  type AgentCheckoutListResponse,
  AgentCheckoutListResponseSchema,
  AgentCheckoutSchema,
  type ConfirmAgentCheckoutRequest,
  ConfirmAgentCheckoutRequestSchema,
  type Order,
  OrderSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import type { Actor } from '../audit/actor.js';
import { CurrentActor } from '../identity/actor.decorator.js';
import { AgentCheckoutService } from './agent-checkout.service.js';

const checkoutId = { schema: AgentCheckoutIdParamSchema };

/** For the signed-in user only: access tokens are not accepted here. */
@ApiTags('agent access')
@Controller('me/agent-checkouts')
export class AgentCheckoutsController {
  constructor(private readonly checkouts: AgentCheckoutService) {}

  /**
   * GET /me/agent-checkouts: lists checkouts that agents prepared for the caller.
   *
   * @param actor - The signed-in caller.
   * @param query - Optionally, the order whose checkout to find.
   * @returns The latest checkouts, newest first.
   */
  @Get()
  @ApiOperation({ summary: 'Checkouts prepared by your agents' })
  @ApiResponse({ status: 200, standardSchema: AgentCheckoutListResponseSchema })
  @ApiErrorResponses(400, 401)
  async list(
    @CurrentActor() actor: Actor,
    @Query({ schema: AgentCheckoutListQuerySchema }) query: AgentCheckoutListQuery,
  ): Promise<AgentCheckoutListResponse> {
    return { items: await this.checkouts.list(actor.userId, query) };
  }

  /**
   * GET /me/agent-checkouts/:checkoutId: returns one prepared checkout for review.
   *
   * @param actor - The signed-in caller.
   * @param id - The checkout id from the path.
   * @returns The checkout with its items and total.
   */
  @Get(':checkoutId')
  @ApiOperation({ summary: 'One checkout prepared by an agent' })
  @ApiResponse({ status: 200, standardSchema: AgentCheckoutSchema })
  @ApiErrorResponses(400, 401, 404)
  get(
    @CurrentActor() actor: Actor,
    @Param('checkoutId', checkoutId) id: string,
  ): Promise<AgentCheckout> {
    return this.checkouts.get(actor.userId, id);
  }

  /**
   * POST /me/agent-checkouts/:checkoutId/confirm: places the order. Confirming again
   * returns the same order.
   *
   * @param actor - The signed-in caller.
   * @param id - The checkout id from the path.
   * @param body - The delivery address.
   * @returns The order, waiting for payment.
   */
  @Post(':checkoutId/confirm')
  @HttpCode(200)
  @RateLimit({ name: 'checkout-ip', by: 'ip', limit: 30, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Confirm an agent’s checkout and place the order',
    description: 'Fails with CONFLICT if the cart, prices or stock changed since it was prepared.',
  })
  @ApiResponse({ status: 200, standardSchema: OrderSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409, 429)
  confirm(
    @CurrentActor() actor: Actor,
    @Param('checkoutId', checkoutId) id: string,
    @Body({ schema: ConfirmAgentCheckoutRequestSchema }) body: ConfirmAgentCheckoutRequest,
  ): Promise<Order> {
    return this.checkouts.confirm(actor, id, body.addressId);
  }

  /**
   * POST /me/agent-checkouts/:checkoutId/reject: turns the checkout down.
   *
   * @param actor - The signed-in caller.
   * @param id - The checkout id from the path.
   * @returns The rejected checkout.
   */
  @Post(':checkoutId/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject an agent’s checkout', description: 'The cart is kept.' })
  @ApiResponse({ status: 200, standardSchema: AgentCheckoutSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  reject(
    @CurrentActor() actor: Actor,
    @Param('checkoutId', checkoutId) id: string,
  ): Promise<AgentCheckout> {
    return this.checkouts.reject(actor, id);
  }
}
