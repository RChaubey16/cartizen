'use client';

import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { type ReactNode, useState } from 'react';
import { Toaster } from '@/components/ui/toast';
import { CartDrawer } from '@/components/cart/cart-drawer';
import { forgetSession } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { signInHref } from '@/lib/return-path';

/**
 * Makes the data cache. Only failures that may pass by themselves are tried again.
 *
 * @returns A new query client.
 */
function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        // Only private data answers 401, so the session has ended: ask to sign in again.
        if (!(error instanceof ApiError) || error.status !== 401) return;
        forgetSession();
        const { pathname, search } = window.location;
        window.location.assign(signInHref(pathname + search));
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failures, error) =>
          failures < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  });
}

/**
 * Wraps the app in what client components need: theme, data cache and toasts.
 *
 * @param props - The page.
 * @returns The wrapped page.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <QueryClientProvider client={client}>
        {children}
        <CartDrawer />
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
