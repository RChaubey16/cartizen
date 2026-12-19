import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { withTimeout } from '@cartizen/shared';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { RedisService } from '../redis/redis.service.js';

export type RateLimitResult = {
  allowed: boolean;
  /** Seconds until the current window resets. */
  retryAfterSeconds: number;
};

const REDIS_TIMEOUT_MS = 250;

/** Increments the counter and starts the window on the first hit, atomically. */
const FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return { current, redis.call('TTL', KEYS[1]) }
`;

/**
 * Fixed-window rate limiting on Redis. Fails open: if Redis is unavailable the
 * request is allowed and a warning is logged, so a cache outage never locks
 * everyone out. (Argon2 hashing still slows brute-force attempts.)
 */
@Injectable()
export class RateLimitService {
  constructor(
    private readonly redis: RedisService,
    @InjectPinoLogger(RateLimitService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Records one attempt and reports whether it is within the limit.
   *
   * @param rule - The rule name, e.g. "login-email".
   * @param identifier - What is being limited, e.g. an IP or email. It is hashed before it reaches Redis.
   * @param limit - Maximum attempts allowed per window.
   * @param windowSeconds - Window length in seconds.
   * @returns Whether the attempt is allowed and when the window resets.
   */
  async consume(
    rule: string,
    identifier: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult> {
    if (this.redis.client.status !== 'ready') {
      this.logger.warn({ rule }, 'Rate limiter unavailable (Redis not ready); allowing request');
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const key = `ratelimit:v1:${rule}:${createHash('sha256').update(identifier).digest('hex').slice(0, 32)}`;
    try {
      const [count, ttl] = (await withTimeout(
        this.redis.client.eval(FIXED_WINDOW_SCRIPT, 1, key, windowSeconds) as Promise<unknown>,
        REDIS_TIMEOUT_MS,
      )) as [number, number];
      return {
        allowed: count <= limit,
        retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch (error) {
      this.logger.warn({ err: error, rule }, 'Rate limiter failed; allowing request');
      return { allowed: true, retryAfterSeconds: 0 };
    }
  }
}
