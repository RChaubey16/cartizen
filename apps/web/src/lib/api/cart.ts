'use client';

import {
  type AddCartItemRequest,
  type Cart,
  type CartItem,
  MAX_CART_LINE_QUANTITY,
} from '@cartizen/contracts';
import { useMutation, type UseMutationResult, useQueryClient } from '@tanstack/react-query';
import { toastError } from '@/components/ui/toast';
import { api } from './client';
import { queryKeys } from './queries';

/** Cart writes run one after the other, so a slow early answer can't undo a later one. */
const CART_WRITES = { id: 'cart' };

/**
 * Adds a variant to the cart. The server's answer replaces the cached cart.
 *
 * @returns The mutation.
 */
export function useAddToCart(): UseMutationResult<Cart, Error, AddCartItemRequest> {
  const client = useQueryClient();
  return useMutation({
    scope: CART_WRITES,
    mutationFn: (item: AddCartItemRequest) => api<Cart>('POST', '/cart/items', item),
    onSuccess: (cart) => client.setQueryData(queryKeys.cart, cart),
  });
}

/**
 * Shows a changed line before the server has answered. Only a preview: every total that
 * counts comes from the server.
 *
 * @param cart - The cart as shown.
 * @param itemId - The line to change.
 * @param quantity - Its new quantity; 0 removes it.
 * @returns The cart to show.
 */
export function previewChange(cart: Cart, itemId: string, quantity: number): Cart {
  const items = cart.items
    .filter((item) => item.id !== itemId || quantity > 0)
    .map((item): CartItem => {
      if (item.id !== itemId) return item;
      const fits = quantity <= lineLimit(item);
      return {
        ...item,
        quantity,
        lineTotal: { ...item.unitPrice, amount: item.unitPrice.amount * quantity },
        issue: item.issue === 'INSUFFICIENT_STOCK' && fits ? null : item.issue,
      };
    });
  const counted = items.filter((item) => item.issue === null);
  const currency = items[0]?.unitPrice.currency;
  return {
    ...cart,
    items,
    itemCount: counted.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: currency
      ? { currency, amount: counted.reduce((sum, item) => sum + item.lineTotal.amount, 0) }
      : null,
    checkoutReady: items.length > 0 && counted.length === items.length,
  };
}

/**
 * Tells how many units of a line can be bought.
 *
 * @param item - The cart line.
 * @returns The limit; 0 when it is sold out.
 */
export function lineLimit(item: CartItem): number {
  if (item.availability === 'OUT_OF_STOCK') return 0;
  return Math.min(MAX_CART_LINE_QUANTITY, item.quantityRemaining ?? Infinity);
}

/**
 * Changes a line's quantity, or removes it with quantity 0. The change shows at once and is
 * taken back if the server refuses it.
 *
 * @returns The mutation.
 */
export function useChangeLine(): UseMutationResult<
  Cart,
  Error,
  { itemId: string; quantity: number }
> {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey: ['change-cart-line'],
    scope: CART_WRITES,
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      quantity === 0
        ? api<Cart>('DELETE', `/cart/items/${itemId}`)
        : api<Cart>('PATCH', `/cart/items/${itemId}`, { quantity }),
    onMutate: async ({ itemId, quantity }) => {
      await client.cancelQueries({ queryKey: queryKeys.cart });
      client.setQueryData<Cart>(
        queryKeys.cart,
        (cart) => cart && previewChange(cart, itemId, quantity),
      );
    },
    onSuccess: (cart) => {
      // Earlier answers would undo what the customer has clicked since.
      if (client.isMutating({ mutationKey: ['change-cart-line'] }) === 1) {
        client.setQueryData(queryKeys.cart, cart);
      }
    },
    onError: (error, change) => {
      void client.invalidateQueries({ queryKey: queryKeys.cart });
      toastError('Couldn’t update your cart', error, () => mutation.mutate(change));
    },
  });
  return mutation;
}
