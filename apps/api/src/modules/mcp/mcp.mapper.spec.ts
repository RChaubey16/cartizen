import { describe, expect, it } from '@jest/globals';
import type { CategoryNode } from '@cartizen/contracts';
import { cleanText, flattenCategories, limitText, toMcpMoney } from './mcp.mapper.js';

describe('toMcpMoney', () => {
  it.each([
    ['INR', 249_900, '₹2,499.00'],
    ['INR', 12_345_678, '₹1,23,456.78'],
    ['JPY', 500, 'JP¥500'],
  ])('formats %s minor units', (currency, amount, display) => {
    expect(toMcpMoney({ amount, currency })).toEqual({ amount, currency, display });
  });
});

describe('cleanText', () => {
  it('removes characters that can hide instructions', () => {
    const hidden = String.fromCodePoint(0xe0049, 0xe0067, 0x202e, 0x7);
    expect(cleanText(`Nice${hidden} bag`)).toBe('Nice bag');
  });

  it('keeps line breaks, emoji and Indic joiners', () => {
    const text = 'Great!\n\tक्‍ष 👩‍💻';
    expect(cleanText(text)).toBe(text);
  });
});

describe('limitText', () => {
  it('leaves short text alone', () => {
    expect(limitText('short', 5)).toEqual({ text: 'short', truncated: false });
  });

  it('cuts long text to the limit', () => {
    expect(limitText('abcdef', 5)).toEqual({ text: 'abcd…', truncated: true });
  });

  it('never splits an emoji', () => {
    expect(limitText('abc😀def', 5).text).toBe('abc…');
  });
});

describe('flattenCategories', () => {
  it('lists parents before children with full paths', () => {
    const node = (id: string, name: string, children: CategoryNode[] = []): CategoryNode => ({
      id,
      slug: id,
      name,
      description: null,
      productCount: 1,
      children,
    });
    const flat = flattenCategories([
      node('a', 'Bags', [node('b', 'Backpacks')]),
      node('c', 'Shoes'),
    ]);
    expect(flat.map(({ id, parentId, path }) => [id, parentId, path])).toEqual([
      ['a', null, 'Bags'],
      ['b', 'a', 'Bags > Backpacks'],
      ['c', null, 'Shoes'],
    ]);
  });
});
