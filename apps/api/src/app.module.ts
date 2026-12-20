import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { GlobalExceptionFilter } from './common/errors/global-exception.filter.js';
import { createLoggerParams } from './common/logging/logger.config.js';
import { createValidationPipe } from './common/validation/validation.pipe.js';
import type { AppConfig } from './config/app-config.js';
import { ConfigModule } from './config/config.module.js';
import { CacheModule } from './infrastructure/cache/cache.module.js';
import { IdempotencyModule } from './infrastructure/idempotency/idempotency.module.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { RateLimitGuard } from './infrastructure/rate-limit/rate-limit.guard.js';
import { RateLimitModule } from './infrastructure/rate-limit/rate-limit.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AgentsModule } from './modules/agents/agents.module.js';
import { CartModule } from './modules/cart/cart.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { AuthGuard } from './modules/identity/auth.guard.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { McpModule } from './modules/mcp/mcp.module.js';
import { ObservabilityModule } from './modules/observability/observability.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({})
export class AppModule {
  /**
   * Assembles the root module: infrastructure, every domain module, and the global
   * error filter, validation pipe and guards (rate limit first, then auth).
   *
   * @param config - The validated application configuration.
   * @returns The root dynamic module.
   */
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        LoggerModule.forRoot(createLoggerParams(config)),
        PrismaModule,
        RedisModule,
        CacheModule,
        IdempotencyModule,
        RateLimitModule,
        ObservabilityModule,
        IdentityModule,
        UsersModule,
        CatalogModule,
        CartModule,
        OrdersModule,
        PaymentsModule,
        AgentsModule,
        AdminModule,
        McpModule,
      ],
      providers: [
        { provide: APP_FILTER, useClass: GlobalExceptionFilter },
        { provide: APP_PIPE, useFactory: createValidationPipe },
        // Guards run in this order: rate limits first, so rejected bursts cost no session lookup.
        { provide: APP_GUARD, useClass: RateLimitGuard },
        // Closed by default: every route needs a session unless marked @Public().
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
