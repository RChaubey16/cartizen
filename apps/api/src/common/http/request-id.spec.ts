import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from '@jest/globals';
import { resolveRequestId } from './request-id.js';

const fakeRequest = (headers: Record<string, string> = {}, id?: string) =>
  ({ headers, id }) as unknown as IncomingMessage & { id?: unknown };

describe('resolveRequestId', () => {
  it('reuses a well-formed incoming x-request-id', () => {
    expect(resolveRequestId(fakeRequest({ 'x-request-id': 'abc-123' }))).toBe('abc-123');
  });

  it('generates a UUID when the header is missing', () => {
    expect(resolveRequestId(fakeRequest())).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('ignores malformed or oversized incoming IDs', () => {
    expect(resolveRequestId(fakeRequest({ 'x-request-id': 'bad id\n<script>' }))).not.toContain(
      'script',
    );
    expect(resolveRequestId(fakeRequest({ 'x-request-id': 'a'.repeat(200) }))).toHaveLength(36);
  });

  it('returns the ID already assigned to the request', () => {
    const req = fakeRequest({ 'x-request-id': 'from-header' });
    const first = resolveRequestId(req);
    expect(resolveRequestId(req)).toBe(first);
  });
});
