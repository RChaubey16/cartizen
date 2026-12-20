'use client';

import { useSyncExternalStore } from 'react';

/** What the desktop cart drawer shows. `added` is the variant that was just put in. */
type DrawerState = { open: boolean; added: string | null };

const CLOSED: DrawerState = { open: false, added: null };
let state = CLOSED;
const listeners = new Set<() => void>();

/**
 * Opens or closes the cart drawer from anywhere in the app.
 *
 * @param open - Whether it is open.
 * @param added - The variant that was just added, to point it out.
 * @returns Nothing; the drawer updates.
 */
export function setCartDrawer(open: boolean, added: string | null = null): void {
  state = { open, added };
  listeners.forEach((listener) => listener());
}

/**
 * Follows the drawer's state.
 *
 * @returns Whether it is open and what was just added.
 */
export function useCartDrawer(): DrawerState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => CLOSED,
  );
}
