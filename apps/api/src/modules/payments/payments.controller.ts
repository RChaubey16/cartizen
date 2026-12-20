import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  OrderIdParamSchema,
  type OrderPaymentResponse,
  OrderPaymentResponseSchema,
  type PaymentSession,
  PaymentSessionSchema,
} from '@cartizen/contracts';
import type { FastifyRequest } from 'fastify';
import { AppException } from '../../common/errors/app.exception.js';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import type { AuthContext } from '../identity/auth-context.js';
import { CurrentAuth, Public } from '../identity/auth.decorators.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider.js';
import { PaymentService } from './payment.service.js';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  /**
   * POST /orders/:orderId/payment: prepares payment for one of the caller's unpaid orders.
   *
   * @param auth - The signed-in customer.
   * @param orderId - The order id from the path.
   * @returns What the browser needs to open the payment window.
   */
  @Post('orders/:orderId/payment')
  @HttpCode(200)
  @RateLimit({ name: 'payment-ip', by: 'ip', limit: 30, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Start paying for an order',
    description:
      'Returns the details for Razorpay Checkout; repeating it returns the same payment. The ' +
      'order becomes PAID only when Razorpay confirms it by webhook, so poll the order after ' +
      'the payment window closes.',
  })
  @ApiResponse({ status: 200, standardSchema: PaymentSessionSchema })
  @ApiErrorResponses(400, 401, 403, 404, 409, 429, 503)
  startPayment(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: OrderIdParamSchema }) orderId: string,
  ): Promise<PaymentSession> {
    return this.payments.startPayment(auth.userId, orderId);
  }

  /**
   * GET /orders/:orderId/payment: tells how the payment of one of the caller's orders stands.
   *
   * @param auth - The signed-in customer.
   * @param orderId - The order id from the path.
   * @returns The payment, or null when paying hasn't started.
   */
  @Get('orders/:orderId/payment')
  @ApiOperation({
    summary: 'Payment status of an order',
    description: 'Shows whether a payment that came after the order expired is being refunded.',
  })
  @ApiResponse({ status: 200, standardSchema: OrderPaymentResponseSchema })
  @ApiErrorResponses(400, 401, 404)
  getPayment(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: OrderIdParamSchema }) orderId: string,
  ): Promise<OrderPaymentResponse> {
    return this.payments.getForCustomer(auth.userId, orderId);
  }

  /**
   * POST /webhooks/razorpay: receives payment events. Public, but every request must carry
   * a valid signature over its raw body; throws UNAUTHORIZED otherwise.
   *
   * @param request - The request with its raw body.
   * @returns An acknowledgement, also for events that were ignored or seen before.
   */
  @Public()
  @Post('webhooks/razorpay')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Razorpay webhook',
    description: 'Called by Razorpay only. Verified with the X-Razorpay-Signature header.',
  })
  @ApiResponse({ status: 200, description: 'Event received' })
  @ApiErrorResponses(400, 401)
  async razorpayWebhook(
    @Req() request: RawBodyRequest<FastifyRequest>,
  ): Promise<{ received: true }> {
    if (!request.rawBody) throw AppException.validation([{ message: 'A JSON body is required' }]);
    await this.payments.handleWebhook(
      this.provider.verifyWebhook(request.rawBody, request.headers),
    );
    return { received: true };
  }
}
