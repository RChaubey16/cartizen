import { describe, expect, it } from '@jest/globals';
import { safeReturnPath, signInHref } from './return-path';

describe('safeReturnPath', () => {
  it('keeps paths on this site', () => {
    expect(safeReturnPath('/account/orders?page=2')).toBe('/account/orders?page=2');
  });

  it.each([
    null,
    '',
    'account',
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    'javascript:alert(1)',
  ])('sends %j home', (next) => {
    expect(safeReturnPath(next)).toBe('/');
  });

  it('survives the round trip through the address', () => {
    const href = signInHref('/search?q=a&b=c');
    const next = new URL(href, 'http://x').searchParams.get('next');
    expect(safeReturnPath(next)).toBe('/search?q=a&b=c');
  });
});
