import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ErrorResponseSchema, HealthResponseSchema } from '@cartizen/contracts';
import { RedisService } from '../src/infrastructure/redis/redis.service.js';
import { createTestApp, TEST_ALLOWED_ORIGIN } from './helpers/create-test-app.js';

describe('HTTP foundation (integration)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('health', () => {
    it('GET /health/live reports the process is alive', async () => {
      const res = await app.inject({ method: 'GET', url: '/health/live' });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: 'ok' });
    });

    it('GET /health/ready checks the database and Redis', async () => {
      const res = await app.inject({ method: 'GET', url: '/health/ready' });
      expect(res.statusCode).toBe(200);
      const body = HealthResponseSchema.parse(res.json());
      expect(body.status).toBe('ok');
      expect(body.checks?.['database']?.status).toBe('up');
      expect(body.checks?.['redis']?.status).toBe('up');
    });

    it('is not served under the /api/v1 prefix', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/health/live' });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('errors and request IDs', () => {
    it('returns the standard error envelope for unknown routes', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist' });
      expect(res.statusCode).toBe(404);
      const body = ErrorResponseSchema.parse(res.json());
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.error.requestId).toBe(res.headers['x-request-id']);
    });

    it('reuses a well-formed incoming x-request-id', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/does-not-exist',
        headers: { 'x-request-id': 'trace-123' },
      });
      expect(res.headers['x-request-id']).toBe('trace-123');
      expect(res.json().error.requestId).toBe('trace-123');
    });

    it('generates a request ID when none is sent', async () => {
      const res = await app.inject({ method: 'GET', url: '/health/live' });
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe('security headers and CORS', () => {
    it('sets helmet security headers', async () => {
      const res = await app.inject({ method: 'GET', url: '/health/live' });
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    });

    it('allows configured origins', async () => {
      const res = await app.inject({
        method: 'OPTIONS',
        url: '/api/v1/anything',
        headers: { origin: TEST_ALLOWED_ORIGIN, 'access-control-request-method': 'GET' },
      });
      expect(res.headers['access-control-allow-origin']).toBe(TEST_ALLOWED_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('does not allow other origins', async () => {
      const res = await app.inject({
        method: 'OPTIONS',
        url: '/api/v1/anything',
        headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
      });
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('OpenAPI', () => {
    it('serves the spec outside production', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/docs/openapi.json' });
      expect(res.statusCode).toBe(200);
      expect(Object.keys(res.json().paths)).toEqual(
        expect.arrayContaining(['/health/live', '/health/ready']),
      );
    });
  });
});

describe('readiness when a dependency is down (integration)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close().catch(() => undefined);
  });

  it('returns 503 without leaking error details', async () => {
    app.get(RedisService).client.disconnect();

    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(503);
    const body = HealthResponseSchema.parse(res.json());
    expect(body.status).toBe('error');
    expect(body.checks?.['redis']?.status).toBe('down');
    expect(body.checks?.['database']?.status).toBe('up');
    expect(res.body).not.toMatch(/ECONNREFUSED|Connection is closed|stack/i);
  });
});
