import type { RatingSummary } from '@cartizen/contracts';

/** Average rounded to one decimal place; null when there are no ratings. */
export function toRatingSummary(average: number | null | undefined, count: number): RatingSummary {
  if (!count || average === null || average === undefined) {
    return { average: null, count: 0 };
  }
  return { average: Math.round(average * 10) / 10, count };
}
