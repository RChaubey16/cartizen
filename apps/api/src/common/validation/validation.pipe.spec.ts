import { describe, expect, it } from '@jest/globals';
import { z } from 'zod';
import { AppException } from '../errors/app.exception.js';
import { createValidationPipe } from './validation.pipe.js';

const schema = z.object({
  email: z.email(),
  items: z.array(z.object({ quantity: z.number().int().min(1) })),
});

const metadata = { type: 'body' as const, metatype: undefined, data: undefined, schema };

describe('createValidationPipe', () => {
  const pipe = createValidationPipe();

  it('returns the parsed value when valid', async () => {
    const value = { email: 'a@example.com', items: [{ quantity: 2 }] };
    await expect(pipe.transform(value, metadata)).resolves.toEqual(value);
  });

  it('throws VALIDATION_FAILED with dotted paths for each issue', async () => {
    const error = await pipe
      .transform({ email: 'nope', items: [{ quantity: 0 }] }, metadata)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppException);
    const appError = error as AppException;
    expect(appError.code).toBe('VALIDATION_FAILED');
    expect(appError.details?.map((d) => d.path)).toEqual(['email', 'items.0.quantity']);
  });

  it('skips parameters without a schema', async () => {
    const value = { anything: true };
    await expect(pipe.transform(value, { ...metadata, schema: undefined })).resolves.toBe(value);
  });
});
