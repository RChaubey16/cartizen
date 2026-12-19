import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createPrismaAdapter, PrismaClient } from '@cartizen/database';
import { AppConfig } from '../../config/app-config.js';

/** The application's single Prisma client, tied to the Nest lifecycle. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: AppConfig) {
    super({
      adapter: createPrismaAdapter({
        connectionString: config.env.DATABASE_URL,
        maxConnections: config.env.DATABASE_POOL_MAX,
      }),
    });
  }

  /**
   * Opens the database connection when the module starts.
   *
   * @returns Resolves once connected.
   */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /**
   * Closes the database connection on shutdown.
   *
   * @returns Resolves once disconnected.
   */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
