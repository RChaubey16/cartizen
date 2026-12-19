import type { IncomingMessage } from 'node:http';
import helmet from '@fastify/helmet';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './common/http/request-id.js';
import { setupSwagger } from './common/openapi/swagger.js';
import type { AppConfig } from './config/app-config.js';

const BODY_LIMIT_BYTES = 1_048_576; // 1 MiB

/**
 * Builds the fully configured application. Used by main.ts and by integration
 * tests, so tests exercise the real HTTP setup.
 */
export async function createApp(config: AppConfig): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    genReqId: (req: IncomingMessage) => resolveRequestId(req),
    bodyLimit: BODY_LIMIT_BYTES,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule.forRoot(config), adapter, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });

  // Swagger UI needs inline scripts, so the CSP is relaxed outside production only.
  await app.register(helmet, { contentSecurityPolicy: config.isProduction ? undefined : false });
  app.enableCors({ origin: config.env.CORS_ORIGINS, credentials: true });

  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (request, reply) => {
      void reply.header(REQUEST_ID_HEADER, request.id);
    });

  if (!config.isProduction) {
    setupSwagger(app);
  }

  return app;
}
