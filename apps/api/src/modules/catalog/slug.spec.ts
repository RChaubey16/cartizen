import { describe, expect, it } from '@jest/globals';
import { slugify, withSuffix } from './slug.js';

describe('slugify', () => {
  it.each([
    ['Everyday Backpack', 'everyday-backpack'],
    ['  Café Crème 2.0 ', 'cafe-creme-2-0'],
    ['Men’s T-Shirt (Pack of 3)', 'men-s-t-shirt-pack-of-3'],
    ['!!!', 'item'],
  ])('%s → %s', (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it('caps the length without a trailing dash', () => {
    const slug = slugify(`${'a'.repeat(79)} b`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('withSuffix', () => {
  it('adds a 6-character hex suffix', () => {
    expect(withSuffix('backpack')).toMatch(/^backpack-[0-9a-f]{6}$/);
  });
});
