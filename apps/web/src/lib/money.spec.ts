import { describe, expect, it } from '@jest/globals';
import { fromMinor, toMinor } from './money';

describe('toMinor', () => {
  it.each([
    ['7499', 749_900],
    ['₹7,499.50', 749_950],
    ['0.1', 10],
    ['1.15', 115],
    ['1,24,999.00', 12_499_900],
  ])('reads %s', (text, minor) => {
    expect(toMinor(text)).toBe(minor);
  });

  it.each(['', '-1', '1.234', 'abc', '1e3', '.5'])('refuses "%s"', (text) => {
    expect(toMinor(text)).toBeNull();
  });
});

it('writes what it reads', () => {
  expect(fromMinor(749_905)).toBe('7499.05');
  expect(toMinor(fromMinor(115))).toBe(115);
});
