'use client';

import type { AddCartItemRequest, Cart } from '@cartizen/contracts';
import { useMutation, type UseMutationResult, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { queryKeys } from './queries';

/**
 * Adds a variant to the cart. The server's answer replaces the cached cart.
 *
 * @returns The mutation.
 */
export function useAddToCart(): UseMutationResult<Cart, Error, AddCartItemRequest> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (item: AddCartItemRequest) => api<Cart>('POST', '/cart/items', item),
    onSuccess: (cart) => client.setQueryData(queryKeys.cart, cart),
  });
}
