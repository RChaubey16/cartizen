import { describe, expect, it, jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import type { RedisService } from '../redis/redis.service.js';
import { CacheService } from './cache.service.js';

function createCache(
  client: Partial<Record<'get' | 'set' | 'del', jest.Mock>> & { status: string },
) {
  const logger = { warn: jest.fn() } as unknown as PinoLogger;
  return { cache: new CacheService({ client } as unknown as RedisService, logger), logger };
}

describe('CacheService', () => {
  it('returns cached JSON without calling the loader', async () => {
    const get = jest.fn(async () => JSON.stringify({ hello: 'world' }));
    const { cache } = createCache({ status: 'ready', get });
    const load = jest.fn(async () => ({ hello: 'db' }));

    await expect(cache.getOrSet('k', 60, load)).resolves.toEqual({ hello: 'world' });
    expect(load).not.toHaveBeenCalled();
  });

  it('loads and stores on a miss', async () => {
    const set = jest.fn(async (..._args: unknown[]) => 'OK');
    const { cache } = createCache({ status: 'ready', get: jest.fn(async () => null), set });

    await expect(cache.getOrSet('k', 60, async () => ({ n: 1 }))).resolves.toEqual({ n: 1 });
    expect(set).toHaveBeenCalledWith('k', '{"n":1}', 'EX', 60);
  });

  it('does not cache null results', async () => {
    const set = jest.fn(async (..._args: unknown[]) => 'OK');
    const { cache } = createCache({ status: 'ready', get: jest.fn(async () => null), set });

    await expect(cache.getOrSet('k', 60, async () => null)).resolves.toBeNull();
    expect(set).not.toHaveBeenCalled();
  });

  it('falls back to the loader when Redis errors', async () => {
    const { cache, logger } = createCache({
      status: 'ready',
      get: jest.fn(async () => {
        throw new Error('READONLY');
      }),
      set: jest.fn(async () => {
        throw new Error('READONLY');
      }),
    });

    await expect(cache.getOrSet('k', 60, async () => 'fresh')).resolves.toBe('fresh');
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });

  it('skips Redis entirely while disconnected', async () => {
    const get = jest.fn();
    const { cache } = createCache({ status: 'reconnecting', get });

    await expect(cache.getOrSet('k', 60, async () => 'fresh')).resolves.toBe('fresh');
    expect(get).not.toHaveBeenCalled();
  });
});
