'use client';

import type { AgentCheckoutListResponse, Cart, CurrentUser } from '@cartizen/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { api, loadSession } from './client';

/** Cache keys, in one place so writes refresh the right data. */
export const queryKeys = {
  user: ['user'],
  cart: ['cart'],
  agentCheckouts: ['agent-checkouts'],
} as const;

/**
 * Tells who is signed in.
 *
 * @returns The user; null for an anonymous visitor, undefined while loading.
 */
export function useUser(): UseQueryResult<CurrentUser | null> {
  return useQuery({
    queryKey: queryKeys.user,
    queryFn: async () => (await loadSession())?.user ?? null,
  });
}

/**
 * Loads the visitor's cart, signed in or not.
 *
 * @returns The cart with live prices and stock.
 */
export function useCart(): UseQueryResult<Cart> {
  return useQuery({ queryKey: queryKeys.cart, queryFn: () => api<Cart>('GET', '/cart') });
}

/**
 * Loads the checkouts that agents prepared for the signed-in user. Checks again every
 * minute, because they arrive while the user is doing something else.
 *
 * @returns The latest checkouts, newest first; stays idle for anonymous visitors.
 */
export function useAgentCheckouts(): UseQueryResult<AgentCheckoutListResponse> {
  const { data: user } = useUser();
  return useQuery({
    queryKey: queryKeys.agentCheckouts,
    queryFn: () => api<AgentCheckoutListResponse>('GET', '/me/agent-checkouts'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
}
