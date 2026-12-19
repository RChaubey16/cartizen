import { SetMetadata } from '@nestjs/common';

export type RateLimitRule = {
  /** Unique rule name; part of the Redis key. */
  name: string;
  limit: number;
  windowSeconds: number;
  /** `ip` limits per client IP; `email` per normalized `email` field in the request body. */
  by: 'ip' | 'email';
};

export const RATE_LIMIT_KEY = 'cartizen:rate-limit';

/** Applies one or more rate-limit rules to a route; every rule must pass. */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_KEY, rules);
