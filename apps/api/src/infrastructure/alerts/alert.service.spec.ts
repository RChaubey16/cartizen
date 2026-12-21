import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import { loadConfig } from '../../config/app-config.js';
import { AlertService } from './alert.service.js';

const logger = { warn: jest.fn() } as unknown as PinoLogger;

function createService(url = '') {
  return new AlertService(
    loadConfig({
      DATABASE_URL: 'postgresql://u:p@localhost/db',
      REDIS_URL: 'redis://localhost',
      AUTH_SECRET: 'x'.repeat(32),
      ALERT_WEBHOOK_URL: url,
    }),
    logger,
  );
}

describe('AlertService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends nothing without a webhook', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    await createService().send('Test', {});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('posts a message that Slack and Discord both read', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
    await createService('https://hooks.example.com/x').send('Payment needs manual attention', {
      outcome: 'AMOUNT_MISMATCH',
      paymentId: null,
    });
    const text = 'Cartizen: Payment needs manual attention\noutcome: AMOUNT_MISMATCH\npaymentId: -';
    expect(fetch).toHaveBeenCalledWith(
      'https://hooks.example.com/x',
      expect.objectContaining({ body: JSON.stringify({ text, content: text }) }),
    );
  });

  it('never throws when the webhook fails', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    await expect(createService('https://hooks.example.com/x').send('Test', {})).resolves.toBe(
      undefined,
    );
    expect(logger.warn).toHaveBeenCalled();
  });
});
