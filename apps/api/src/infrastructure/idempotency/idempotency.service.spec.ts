import { describe, expect, it } from '@jest/globals';
import { canonicalJson, IdempotencyService } from './idempotency.service.js';

describe('canonicalJson', () => {
  it('ignores key order and undefined values', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }], e: undefined })).toBe(
      '{"a":[2,{"c":4,"d":3}],"b":1}',
    );
  });
});

describe('IdempotencyService.hashRequest', () => {
  const service = new IdempotencyService();

  it('gives equal bodies the same hash regardless of key order', () => {
    expect(service.hashRequest({ addressId: 'x', expectedTotalMinor: 5 })).toBe(
      service.hashRequest({ expectedTotalMinor: 5, addressId: 'x' }),
    );
  });

  it('gives different bodies different hashes', () => {
    expect(service.hashRequest({ addressId: 'x' })).not.toBe(
      service.hashRequest({ addressId: 'y' }),
    );
  });
});
