import { describe, expect, it, jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import type { RedisService } from '../redis/redis.service.js';
import { RateLimitService } from './rate-limit.service.js';

function createLimiter(status: string, evalImpl: (...args: unknown[]) => Promise<unknown>) {
  const evalMock = jest.fn(evalImpl);
  const logger = { warn: jest.fn() } as unknown as PinoLogger;
  const limiter = new RateLimitService(
    { client: { status, eval: evalMock } } as unknown as RedisService,
    logger,
  );
  return { limiter, evalMock, logger };
}

describe('RateLimitService', () => {
  it('allows attempts within the limit', async () => {
    const { limiter } = createLimiter('ready', async () => [3, 42]);
    await expect(limiter.consume('login-ip', '1.2.3.4', 5, 60)).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 42,
    });
  });

  it('blocks attempts over the limit', async () => {
    const { limiter } = createLimiter('ready', async () => [6, 30]);
    await expect(limiter.consume('login-ip', '1.2.3.4', 5, 60)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it('hashes identifiers so no PII reaches Redis keys', async () => {
    const { limiter, evalMock } = createLimiter('ready', async () => [1, 60]);
    await limiter.consume('login-email', 'priya@example.com', 5, 60);
    const key = evalMock.mock.calls[0]?.[2] as string;
    expect(key).toMatch(/^ratelimit:v1:login-email:[0-9a-f]{32}$/);
    expect(key).not.toContain('priya');
  });

  it('fails open when Redis errors', async () => {
    const { limiter, logger } = createLimiter('ready', async () => {
      throw new Error('LOADING');
    });
    await expect(limiter.consume('r', 'id', 1, 60)).resolves.toMatchObject({ allowed: true });
    expect(logger.warn).toHaveBeenCalled();
  });

  it('fails open without calling Redis while disconnected', async () => {
    const { limiter, evalMock } = createLimiter('reconnecting', async () => [1, 60]);
    await expect(limiter.consume('r', 'id', 1, 60)).resolves.toMatchObject({ allowed: true });
    expect(evalMock).not.toHaveBeenCalled();
  });
});
