import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';
import { OrderService } from './order.service.js';

/**
 * Runs the unpaid-order expiry on a timer, so stock held by abandoned checkouts
 * goes back on sale. Turned off when ORDER_EXPIRY_SWEEP_SECONDS is 0 (tests).
 * Several API instances may run it at once; OrderService.expireStale is safe for that.
 */
@Injectable()
export class OrderExpiryService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly orders: OrderService,
    private readonly config: AppConfig,
    @InjectPinoLogger(OrderExpiryService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Starts the timer once the app is up, unless the sweep is turned off.
   *
   * @returns Nothing; the timer runs in the background and doesn't keep the process alive.
   */
  onApplicationBootstrap(): void {
    const seconds = this.config.env.ORDER_EXPIRY_SWEEP_SECONDS;
    if (seconds === 0) return;
    this.timer = setInterval(() => void this.sweep(), seconds * 1000);
    this.timer.unref();
  }

  /**
   * Stops the timer on shutdown.
   *
   * @returns Nothing; no further sweeps start.
   */
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /**
   * Expires overdue unpaid orders once. Skips the run if the previous one is
   * still going. Errors are logged, never thrown, so the timer keeps running.
   *
   * @returns Resolves once the run is done.
   */
  async sweep(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const expired = await this.orders.expireStale();
      if (expired > 0) this.logger.info({ expired }, 'Expired unpaid orders');
    } catch (error) {
      this.logger.error({ err: error }, 'Order expiry sweep failed');
    } finally {
      this.running = false;
    }
  }
}
