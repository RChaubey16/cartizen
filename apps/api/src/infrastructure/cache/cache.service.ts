import { Injectable } from '@nestjs/common';
import { withTimeout } from '@cartizen/shared';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { RedisService } from '../redis/redis.service.js';

const REDIS_TIMEOUT_MS = 250;

/**
 * JSON cache on Redis. A cache, never a source of truth: any Redis failure is
 * logged and treated as a miss, so reads fall back to the database.
 */
@Injectable()
export class CacheService {
  constructor(
    private readonly redis: RedisService,
    @InjectPinoLogger(CacheService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Returns a cached value, or loads, caches and returns it on a miss.
   * Null and undefined results are not cached. Redis failures count as a miss.
   *
   * @param key - The cache key.
   * @param ttlSeconds - How long to keep the value, in seconds.
   * @param load - Loads the value from the source of truth on a miss.
   * @returns The cached or freshly loaded value.
   */
  async getOrSet<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }
    const value = await load();
    if (value !== null && value !== undefined) {
      await this.set(key, value, ttlSeconds);
    }
    return value;
  }

  /**
   * Reads and parses a cached JSON value. Any Redis failure is logged and
   * treated as a miss.
   *
   * @param key - The cache key.
   * @returns The cached value, or undefined on a miss or failure.
   */
  async get<T>(key: string): Promise<T | undefined> {
    if (!this.isReady()) return undefined;
    try {
      const raw = await withTimeout(this.redis.client.get(key), REDIS_TIMEOUT_MS);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch (error) {
      this.logger.warn({ err: error, key }, 'Cache read failed; falling back to source');
      return undefined;
    }
  }

  /**
   * Stores a value as JSON with an expiry. Failures are logged and ignored.
   *
   * @param key - The cache key.
   * @param value - Any JSON-serializable value.
   * @param ttlSeconds - How long to keep the value, in seconds.
   * @returns Resolves once the write has finished or failed.
   */
  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.isReady()) return;
    try {
      await withTimeout(
        this.redis.client.set(key, JSON.stringify(value), 'EX', ttlSeconds),
        REDIS_TIMEOUT_MS,
      );
    } catch (error) {
      this.logger.warn({ err: error, key }, 'Cache write failed');
    }
  }

  /**
   * Deletes cache entries. Failures are logged and ignored.
   *
   * @param keys - The cache keys to delete.
   * @returns Resolves once the delete has finished or failed.
   */
  async delete(...keys: string[]): Promise<void> {
    if (keys.length === 0 || !this.isReady()) return;
    try {
      await withTimeout(this.redis.client.del(...keys), REDIS_TIMEOUT_MS);
    } catch (error) {
      this.logger.warn({ err: error, keys }, 'Cache delete failed');
    }
  }

  /**
   * Checks whether Redis is connected, so a disconnected Redis is skipped
   * instead of waiting on timeouts.
   *
   * @returns True when the Redis connection is ready.
   */
  private isReady(): boolean {
    return this.redis.client.status === 'ready';
  }
}
