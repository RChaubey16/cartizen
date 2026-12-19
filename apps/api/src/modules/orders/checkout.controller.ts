import { Body, Controller, Headers, HttpCode, Post, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type CheckoutRequest,
  CheckoutRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENT_REPLAY_HEADER,
  IdempotencyKeySchema,
  type Order,
  OrderSchema,
} from '@cartizen/contracts';
import type { FastifyReply } from 'fastify';
import { AppException } from '../../common/errors/app.exception.js';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import type { AuthContext } from '../identity/auth-context.js';
import { CurrentAuth } from '../identity/auth.decorators.js';
import { CheckoutService } from './checkout.service.js';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  /**
   * POST /checkout: turns the caller's cart into an order awaiting payment.
   * Requires an Idempotency-Key header; a retry with the same key and body
   * returns the original order with an `Idempotent-Replayed: true` header.
   *
   * @param auth - The signed-in customer.
   * @param key - The Idempotency-Key header.
   * @param body - The delivery address and optional expected total.
   * @param reply - The response, for the replay header.
   * @returns The new (or replayed) order.
   */
  @Post()
  @HttpCode(201)
  @RateLimit({ name: 'checkout-ip', by: 'ip', limit: 30, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Place an order from your cart',
    description:
      'Prices and stock are re-checked on the server and stock is reserved atomically. ' +
      'The order waits in PENDING_PAYMENT and expires if unpaid. Retries with the same ' +
      'Idempotency-Key return the original order.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'A unique key per checkout attempt, e.g. a UUID',
  })
  @ApiResponse({ status: 201, standardSchema: OrderSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409, 429)
  async checkout(
    @CurrentAuth() auth: AuthContext,
    @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined,
    @Body({ schema: CheckoutRequestSchema }) body: CheckoutRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Order> {
    const parsedKey = IdempotencyKeySchema.safeParse(key);
    if (!parsedKey.success) {
      throw AppException.validation([
        {
          path: 'Idempotency-Key',
          message: key ? 'must be 8-128 letters, digits or _ . : -' : 'header is required',
        },
      ]);
    }
    const { order, replayed } = await this.checkoutService.checkout(
      auth.userId,
      parsedKey.data,
      body,
    );
    if (replayed) void reply.header(IDEMPOTENT_REPLAY_HEADER, 'true');
    return order;
  }
}
