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

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
