'use client';

import { useSyncExternalStore } from 'react';

const DESKTOP = '(min-width: 1024px)';

/**
 * Watches whether the window is at least 1024 px wide. For behaviour only; use CSS for layout.
 *
 * @returns True on desktop widths, false on the server.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESKTOP);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}
