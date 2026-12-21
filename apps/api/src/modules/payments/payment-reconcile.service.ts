import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';
import { SweepJob } from '../../infrastructure/jobs/sweep-job.js';
import { PaymentService } from './payment.service.js';

/**
 * Looks up payments whose webhook never came, so a customer who paid isn't left with an
 * order that expires. Runs at the same interval as order expiry.
 */
@Injectable()
export class PaymentReconcileService extends SweepJob {
  constructor(
    private readonly payments: PaymentService,
    config: AppConfig,
    @InjectPinoLogger(PaymentReconcileService.name) logger: PinoLogger,
  ) {
    super('payment-reconcile', config.env.ORDER_EXPIRY_SWEEP_SECONDS, logger);
  }

  /**
   * Checks the payments that are due.
   *
   * @returns How many captured payments were found.
   */
  protected run(): Promise<number> {
    return this.payments.reconcile();
  }
}
