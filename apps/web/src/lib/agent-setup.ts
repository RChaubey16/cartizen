import type { AccessTokenScope } from '@cartizen/contracts';

/** What each permission lets an agent do, in the user's words. */
export const SCOPES: Record<AccessTokenScope, { short: string; title: string; hint: string }> = {
  'cart:write': {
    short: 'Cart',
    title: 'See and change your cart',
    hint: 'Add, update and remove items.',
  },
  'orders:read': {
    short: 'Orders',
    title: 'See the status of your orders',
    hint: 'Read order numbers, items, totals and status. Never your address.',
  },
  'checkout:initiate': {
    short: 'Checkout',
    title: 'Prepare a checkout for you to confirm',
    hint: 'Sends you a link. Nothing is ordered until you confirm here.',
  },
};

/**
 * Finds the public address of the API. In production the API shares the shop's host, so the
 * built-in address is empty and the shop's own address is used.
 *
 * @returns E.g. "https://shop.example.com" or "http://localhost:4000".
 */
export function publicApiUrl(): string {
  const built = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  if (built) return built;
  return typeof window === 'undefined' ? (process.env['SITE_URL'] ?? '') : window.location.origin;
}

/**
 * Builds the command that connects Claude Code to the shop.
 *
 * @param token - The access token; a placeholder when left out.
 * @returns The command.
 */
export function connectionCommand(token = 'ctz_…'): string {
  return `claude mcp add --transport http cartizen ${publicApiUrl()}/mcp --header "Authorization: Bearer ${token}"`;
}
