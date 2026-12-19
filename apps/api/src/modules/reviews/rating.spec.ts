import { describe, expect, it } from '@jest/globals';
import { toRatingSummary } from './rating.js';

describe('toRatingSummary', () => {
  it('rounds the average to one decimal', () => {
    expect(toRatingSummary(4.2666, 15)).toEqual({ average: 4.3, count: 15 });
  });

  it('returns null average when there are no reviews', () => {
    expect(toRatingSummary(null, 0)).toEqual({ average: null, count: 0 });
    expect(toRatingSummary(4, 0)).toEqual({ average: null, count: 0 });
  });
});
