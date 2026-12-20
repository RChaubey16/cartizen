'use client';

import type {
  Address,
  AddressListResponse,
  AgentCheckoutListResponse,
  Cart,
  CurrentUser,
  Order,
  OrderPaymentResponse,
} from '@cartizen/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { api, loadSession } from './client';

/** Cache keys, in one place so writes refresh the right data. */
export const queryKeys = {
  user: ['user'],
  cart: ['cart'],
  agentCheckouts: ['agent-checkouts'],
  addresses: ['addresses'],
  orders: ['orders'],
  order: (id: string) => ['orders', id],
  orderPayment: (id: string) => ['orders', id, 'payment'],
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

/**
 * Loads the signed-in user's saved addresses, the default first.
 *
 * @returns The addresses.
 */
export function useAddresses(): UseQueryResult<Address[]> {
  return useQuery({
    queryKey: queryKeys.addresses,
    queryFn: async () => {
      const { items } = await api<AddressListResponse>('GET', '/me/addresses');
      return items.toSorted((a, b) => Number(b.isDefault) - Number(a.isDefault));
    },
  });
}

/**
 * Loads one of the user's orders.
 *
 * @param id - The order's id.
 * @param pollMs - How often to check again while it awaits payment; false to load it once.
 * @returns The order.
 */
export function useOrder(id: string, pollMs: number | false = false): UseQueryResult<Order> {
  return useQuery({
    queryKey: queryKeys.order(id),
    queryFn: () => api<Order>('GET', `/orders/${id}`),
    refetchInterval: ({ state }) =>
      state.data === undefined || state.data.status === 'PENDING_PAYMENT' ? pollMs : false,
  });
}

/**
 * Loads where an order's online payment stands.
 *
 * @param id - The order's id.
 * @param enabled - Set to false while the answer isn't needed.
 * @returns The payment, or null when the customer never started to pay.
 */
export function useOrderPayment(
  id: string,
  enabled = true,
): UseQueryResult<OrderPaymentResponse['payment']> {
  return useQuery({
    queryKey: queryKeys.orderPayment(id),
    queryFn: async () => (await api<OrderPaymentResponse>('GET', `/orders/${id}/payment`)).payment,
    enabled,
  });
}
