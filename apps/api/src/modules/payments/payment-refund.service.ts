import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';
import { SweepJob } from '../../infrastructure/jobs/sweep-job.js';
import { PaymentService } from './payment.service.js';

/**
 * Refunds late payments on a timer, at the same interval as order expiry (which is what
 * causes most of them).
 */
@Injectable()
export class PaymentRefundService extends SweepJob {
  constructor(
    private readonly payments: PaymentService,
    config: AppConfig,
    @InjectPinoLogger(PaymentRefundService.name) logger: PinoLogger,
  ) {
    super('payment-refund', config.env.ORDER_EXPIRY_SWEEP_SECONDS, logger);
  }

  /**
   * Refunds the payments that are waiting for it.
   *
   * @returns How many payments were refunded.
   */
  protected run(): Promise<number> {
    return this.payments.refundPending();
  }
}
