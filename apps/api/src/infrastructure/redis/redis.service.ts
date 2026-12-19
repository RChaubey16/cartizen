import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfig } from '../../config/app-config.js';

/** Owns the shared Redis connection (caching, rate limiting, short-lived coordination). */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  readonly client: Redis;

  constructor(config: AppConfig) {
    this.client = new Redis(config.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
  }

  /**
   * Connects to Redis when the module starts.
   *
   * @returns Resolves once connected.
   */
  async onModuleInit(): Promise<void> {
    await this.client.connect();
  }

  /**
   * Closes the Redis connection gracefully on shutdown.
   *
   * @returns Resolves once the connection is closed.
   */
  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
