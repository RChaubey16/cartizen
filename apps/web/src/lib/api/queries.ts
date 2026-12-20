'use client';

import type {
  AccessToken,
  AccessTokenListResponse,
  Address,
  AddressListResponse,
  AgentCheckout,
  AgentCheckoutListResponse,
  Cart,
  CurrentUser,
  Order,
  OrderListResponse,
  OrderPaymentResponse,
  OrderStatus,
} from '@cartizen/contracts';
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { api, loadSession } from './client';

/** Cache keys, in one place so writes refresh the right data. */
export const queryKeys = {
  user: ['user'],
  cart: ['cart'],
  accessTokens: ['access-tokens'],
  agentCheckouts: ['agent-checkouts'],
  agentCheckout: (id: string) => ['agent-checkouts', id],
  orderAgentCheckout: (orderId: string) => ['agent-checkouts', 'order', orderId],
  addresses: ['addresses'],
  orders: ['orders'],
  orderList: (status: OrderStatus | undefined, page: number) => ['orders', 'list', status, page],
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

/** How many orders a page of the order history holds. */
export const ORDERS_PER_PAGE = 10;

/**
 * Loads a page of the signed-in user's orders, newest first.
 *
 * @param status - Only orders with this status; undefined for all.
 * @param page - The page, from 1.
 * @returns The orders; the previous page stays visible while the next one loads.
 */
export function useOrders(
  status: OrderStatus | undefined,
  page: number,
): UseQueryResult<OrderListResponse> {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(ORDERS_PER_PAGE),
    ...(status ? { status } : {}),
  });
  return useQuery({
    queryKey: queryKeys.orderList(status, page),
    queryFn: () => api<OrderListResponse>('GET', `/orders?${query}`),
    placeholderData: keepPreviousData,
  });
}

/**
 * Loads the signed-in user's access tokens, without their secrets.
 *
 * @returns The tokens, also expired and revoked ones.
 */
export function useAccessTokens(): UseQueryResult<AccessToken[]> {
  return useQuery({
    queryKey: queryKeys.accessTokens,
    queryFn: async () => (await api<AccessTokenListResponse>('GET', '/me/access-tokens')).items,
  });
}

/**
 * Loads one checkout that an agent prepared.
 *
 * @param id - The checkout's id.
 * @returns The checkout; checked every 15 seconds while it waits, since an agent can replace it.
 */
export function useAgentCheckout(id: string): UseQueryResult<AgentCheckout> {
  return useQuery({
    queryKey: queryKeys.agentCheckout(id),
    queryFn: () => api<AgentCheckout>('GET', `/me/agent-checkouts/${id}`),
    refetchInterval: ({ state }) => (state.data?.status === 'PENDING' ? 15_000 : false),
  });
}

/**
 * Finds the agent checkout that an order came from.
 *
 * @param orderId - The order's id.
 * @returns The checkout, or null when the user placed the order without an agent.
 */
export function useOrderAgentCheckout(orderId: string): UseQueryResult<AgentCheckout | null> {
  return useQuery({
    queryKey: queryKeys.orderAgentCheckout(orderId),
    queryFn: async () =>
      (await api<AgentCheckoutListResponse>('GET', `/me/agent-checkouts?orderId=${orderId}`))
        .items[0] ?? null,
  });
}
