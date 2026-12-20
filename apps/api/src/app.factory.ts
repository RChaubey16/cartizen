import type { IncomingMessage } from 'node:http';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { createOriginCheck } from './common/http/origin-check.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './common/http/request-id.js';
import { setupSwagger } from './common/openapi/swagger.js';
import type { AppConfig } from './config/app-config.js';

const BODY_LIMIT_BYTES = 1_048_576; // 1 MiB

/**
 * Builds the fully configured application: Fastify with request ids and proxy trust,
 * the `/api/v1` prefix (except health and `/mcp`), security headers, CORS, cookies, the Origin check and (outside
 * production) Swagger. Used by main.ts and by integration tests, so tests exercise the
 * real HTTP setup.
 *
 * @param config - The validated application configuration.
 * @returns The initialised-but-not-listening Nest application.
 */
export async function createApp(config: AppConfig): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    genReqId: (req: IncomingMessage) => resolveRequestId(req),
    bodyLimit: BODY_LIMIT_BYTES,
    // Behind a reverse proxy, trust X-Forwarded-* from that many hops only, so
    // request.ip (used for rate limiting) can't be spoofed by clients.
    trustProxy: (_address: string, hop: number) => hop < config.env.TRUST_PROXY_HOPS,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule.forRoot(config), adapter, {
    bufferLogs: true,
    // Keeps the exact bytes of JSON bodies: webhook signatures are computed over them.
    rawBody: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
      { path: 'mcp', method: RequestMethod.ALL },
    ],
  });

  // Swagger UI needs inline scripts, so the CSP is relaxed outside production only.
  await app.register(helmet, { contentSecurityPolicy: config.isProduction ? undefined : false });
  app.enableCors({ origin: config.env.CORS_ORIGINS, credentials: true });
  await app.register(cookie);

  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (request, reply) => {
      void reply.header(REQUEST_ID_HEADER, request.id);
    })
    .addHook('onRequest', createOriginCheck(config.env.CORS_ORIGINS));

  if (!config.isProduction) {
    setupSwagger(app);
  }

  return app;
}
