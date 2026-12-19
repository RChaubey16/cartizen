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

  /** Returns the cached value or loads, caches and returns it. Null results are not cached. */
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

  async delete(...keys: string[]): Promise<void> {
    if (keys.length === 0 || !this.isReady()) return;
    try {
      await withTimeout(this.redis.client.del(...keys), REDIS_TIMEOUT_MS);
    } catch (error) {
      this.logger.warn({ err: error, keys }, 'Cache delete failed');
    }
  }

  /** Skip Redis entirely while it is disconnected instead of waiting on timeouts. */
  private isReady(): boolean {
    return this.redis.client.status === 'ready';
  }
}
