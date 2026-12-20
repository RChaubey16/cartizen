import type { AccessTokenScope } from '@cartizen/contracts';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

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
 * Builds the command that connects Claude Code to the shop.
 *
 * @param token - The access token; a placeholder when left out.
 * @returns The command.
 */
export function connectionCommand(token = 'ctz_…'): string {
  return `claude mcp add --transport http cartizen ${API_URL}/mcp --header "Authorization: Bearer ${token}"`;
}
