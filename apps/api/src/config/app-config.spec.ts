import { describe, expect, it } from '@jest/globals';
import { loadConfig } from './app-config.js';

const validEnv = {
  DATABASE_URL: 'postgresql://user:secret-password@localhost:5432/cartizen',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'test-secret-that-is-at-least-32-characters-long',
};

describe('loadConfig', () => {
  it('applies defaults for optional values', () => {
    const config = loadConfig(validEnv);
    expect(config.env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DATABASE_POOL_MAX: 10,
      CORS_ORIGINS: [],
      SESSION_TTL_DAYS: 30,
      TRUST_PROXY_HOPS: 0,
      ORDER_PAYMENT_TTL_MINUTES: 30,
      ORDER_EXPIRY_SWEEP_SECONDS: 60,
    });
    expect(config.isProduction).toBe(false);
  });

  it('parses comma-separated CORS origins', () => {
    const config = loadConfig({
      ...validEnv,
      CORS_ORIGINS: 'http://localhost:3000, https://shop.example.com,',
    });
    expect(config.env.CORS_ORIGINS).toEqual(['http://localhost:3000', 'https://shop.example.com']);
  });

  it('coerces numeric values', () => {
    expect(loadConfig({ ...validEnv, PORT: '8080' }).env.PORT).toBe(8080);
  });

  it('fails fast listing every invalid variable', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/DATABASE_URL[\s\S]*REDIS_URL|PORT/);
  });

  it('leaves payments off when the Razorpay variables are empty', () => {
    const env = { ...validEnv, RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' };
    expect(loadConfig(env).env.RAZORPAY_KEY_ID).toBeUndefined();
  });

  it('refuses partial or live Razorpay credentials', () => {
    expect(() => loadConfig({ ...validEnv, RAZORPAY_KEY_ID: 'rzp_test_abc' })).toThrow(
      /RAZORPAY_KEY_SECRET[\s\S]*RAZORPAY_WEBHOOK_SECRET/,
    );
    expect(() =>
      loadConfig({
        ...validEnv,
        RAZORPAY_KEY_ID: 'rzp_live_abc',
        RAZORPAY_KEY_SECRET: 'secret',
        RAZORPAY_WEBHOOK_SECRET: 'webhook-secret-0123',
      }),
    ).toThrow(/test-mode/);
  });

  it('requires a long AUTH_SECRET', () => {
    expect(() => loadConfig({ ...validEnv, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
  });

  it('rejects a database URL with the wrong protocol', () => {
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('never echoes values in the error message', () => {
    try {
      loadConfig({ ...validEnv, REDIS_URL: 'http://not-redis-secret-token' });
      throw new Error('expected loadConfig to throw');
    } catch (error) {
      expect((error as Error).message).not.toContain('secret-token');
    }
  });
});
