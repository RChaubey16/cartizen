import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@cartizen/contracts';
import { withTimeout } from '@cartizen/shared';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';

type CheckResult = NonNullable<HealthResponse['checks']>[string];

const CHECK_TIMEOUT_MS = 2_000;

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @InjectPinoLogger(HealthService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Checks whether the app can serve traffic: the database and Redis must
   * both respond.
   *
   * @returns The overall status plus the result and latency of each check.
   */
  async readiness(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([
      this.check('database', () => this.prisma.$queryRaw`SELECT 1`),
      this.check('redis', () => this.redis.client.ping()),
    ]);
    const checks = { database, redis };
    const healthy = Object.values(checks).every((check) => check.status === 'up');
    return { status: healthy ? 'ok' : 'error', checks };
  }

  /**
   * Runs one dependency probe with a timeout. Failure details are logged,
   * never returned.
   *
   * @param name - The check name used in logs.
   * @param probe - The call that must succeed.
   * @returns Whether the dependency is up, with its latency.
   */
  private async check(name: string, probe: () => Promise<unknown>): Promise<CheckResult> {
    const started = performance.now();
    const latencyMs = () => Math.round((performance.now() - started) * 10) / 10;
    try {
      await withTimeout(probe(), CHECK_TIMEOUT_MS);
      return { status: 'up', latencyMs: latencyMs() };
    } catch (error) {
      // Details go to the logs only; the response never exposes internals.
      this.logger.warn({ err: error, check: name }, 'Readiness check failed');
      return { status: 'down', latencyMs: latencyMs() };
    }
  }
}
