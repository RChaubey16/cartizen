import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';

/**
 * Base for small background jobs that repeat on a timer. One instance never overlaps
 * itself, but several API instances may run the same job at once, so `run` must be safe
 * for that. An interval of 0 turns the job off (tests).
 */
export abstract class SweepJob implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  protected constructor(
    private readonly name: string,
    private readonly intervalSeconds: number,
    private readonly logger: PinoLogger,
  ) {}

  /**
   * Does one round of work.
   *
   * @returns How many items were handled, for the log.
   */
  protected abstract run(): Promise<number>;

  /**
   * Starts the timer once the app is up, unless the job is turned off.
   *
   * @returns Nothing; the timer runs in the background and doesn't keep the process alive.
   */
  onApplicationBootstrap(): void {
    if (this.intervalSeconds === 0) return;
    this.timer = setInterval(() => void this.sweep(), this.intervalSeconds * 1000);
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
   * Runs the job once, or skips if the previous round is still going. Errors are logged,
   * never thrown, so the timer keeps running.
   *
   * @returns Resolves once the round is done.
   */
  async sweep(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const handled = await this.run();
      if (handled > 0) this.logger.info({ job: this.name, handled }, 'Sweep finished');
    } catch (error) {
      this.logger.error({ err: error, job: this.name }, 'Sweep failed');
    } finally {
      this.running = false;
    }
  }
}
