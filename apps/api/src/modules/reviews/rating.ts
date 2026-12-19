import type { RatingSummary } from '@cartizen/contracts';

/**
 * Summarises ratings for display: the average rounded to one decimal place.
 *
 * @param average - The raw average rating, if any.
 * @param count - How many ratings there are.
 * @returns The summary; average is null and count 0 when there are no ratings.
 */
export function toRatingSummary(average: number | null | undefined, count: number): RatingSummary {
  if (!count || average === null || average === undefined) {
    return { average: null, count: 0 };
  }
  return { average: Math.round(average * 10) / 10, count };
}
