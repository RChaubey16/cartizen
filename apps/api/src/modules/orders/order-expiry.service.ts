import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';
import { SweepJob } from '../../infrastructure/jobs/sweep-job.js';
import { OrderService } from './order.service.js';

/** Expires unpaid orders on a timer, so stock held by abandoned checkouts goes back on sale. */
@Injectable()
export class OrderExpiryService extends SweepJob {
  constructor(
    private readonly orders: OrderService,
    config: AppConfig,
    @InjectPinoLogger(OrderExpiryService.name) logger: PinoLogger,
  ) {
    super('order-expiry', config.env.ORDER_EXPIRY_SWEEP_SECONDS, logger);
  }

  /**
   * Expires the orders that are due.
   *
   * @returns How many orders were expired.
   */
  protected run(): Promise<number> {
    return this.orders.expireStale();
  }
}
