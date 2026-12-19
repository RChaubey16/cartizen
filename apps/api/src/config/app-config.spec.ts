import { describe, expect, it } from '@jest/globals';
import { loadConfig } from './app-config.js';

const validEnv = {
  DATABASE_URL: 'postgresql://user:secret-password@localhost:5432/cartizen',
  REDIS_URL: 'redis://localhost:6379',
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
