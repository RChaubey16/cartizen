'use client';

import { CircleAlert, Check, Info } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Toaster as Sonner, toast } from 'sonner';
import { useIsDesktop } from '@/lib/use-is-desktop';
import { ApiError } from '@/lib/api/error';

/**
 * Shows toasts: bottom right on desktop, at the top on phones.
 *
 * @returns The toast region.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  const isDesktop = useIsDesktop();
  return (
    <Sonner
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position={isDesktop ? 'bottom-right' : 'top-center'}
      closeButton
      icons={{
        success: <Check className="size-4 text-success" aria-hidden />,
        error: <CircleAlert className="size-4 text-destructive" aria-hidden />,
        info: <Info className="size-4" aria-hidden />,
      }}
      toastOptions={{
        classNames: {
          toast: '!rounded-md !border !border-border !bg-popover !font-sans !shadow-float',
          title: '!text-sm !font-semibold !text-popover-foreground',
          description: '!text-sm !text-muted-foreground',
          actionButton:
            '!bg-transparent !px-0 !text-sm !font-semibold !text-popover-foreground underline underline-offset-4',
        },
      }}
    />
  );
}

/**
 * Tells the user that an action failed. Stays until dismissed.
 *
 * @param title - What failed, e.g. "Couldn’t update your cart".
 * @param error - The error; the API's message is shown when there is one.
 * @param retry - Runs when the user chooses to try again.
 * @returns Nothing; the toast is shown.
 */
export function toastError(title: string, error: unknown, retry?: () => void): void {
  if (error instanceof ApiError && error.code === 'RATE_LIMITED') {
    toast.info('Too many requests', { description: 'Wait a few seconds, then try again.' });
    return;
  }
  toast.error(title, {
    description: error instanceof ApiError ? error.message : 'Try again in a moment.',
    duration: Infinity,
    ...(retry ? { action: { label: 'Retry', onClick: retry } } : {}),
  });
}
