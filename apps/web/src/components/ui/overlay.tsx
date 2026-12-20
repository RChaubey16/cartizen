'use client';

import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const SIDES = {
  center:
    'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-1/2 rounded-lg data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in',
  bottom: 'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-lg [--slide-from:translateY(100%)]',
  left: 'inset-y-0 left-0 w-full max-w-sm [--slide-from:translateX(-100%)]',
  right: 'inset-y-0 right-0 w-full max-w-md [--slide-from:translateX(100%)]',
  /** Fills a phone's screen; a centred dialog from 768 px. Made for forms. */
  form: 'inset-0 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[calc(100dvh-4rem)] md:w-full md:max-w-lg md:-translate-1/2 md:rounded-lg',
  full: 'inset-0 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in',
} as const;

const SLIDE =
  'data-[state=closed]:animate-slide-out data-[state=open]:animate-slide-in motion-reduce:data-[state=closed]:animate-fade-out motion-reduce:data-[state=open]:animate-fade-in';

type OverlayProps = {
  title: ReactNode;
  /** Keeps the title for screen readers only. */
  hideHeader?: boolean;
  description?: ReactNode;
  side: keyof typeof SIDES;
  /** The element that opens it; leave out when `open` is controlled elsewhere. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Stays in view below the scrolling content, e.g. for buttons. */
  footer?: ReactNode;
  /** Ignores Escape and clicks outside, for content that can't be shown again. */
  persistent?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * Everything that opens above the page: centred dialogs, bottom sheets and side drawers.
 * Focus is trapped inside, Escape closes it, and focus returns to the trigger.
 *
 * @param props - The side, title, trigger and content.
 * @returns The overlay with its trigger.
 */
export function Overlay({
  title,
  hideHeader = false,
  description,
  side,
  trigger,
  open,
  onOpenChange,
  footer,
  persistent = false,
  className,
  children,
}: OverlayProps) {
  const slides = side === 'left' || side === 'right' || side === 'bottom';
  return (
    <Radix.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <Radix.Content
          onOpenAutoFocus={(event) => {
            // Forms start at their first field instead of the close button.
            const field =
              side === 'form' &&
              (event.currentTarget as HTMLElement).querySelector<HTMLElement>('input, select');
            if (!field) return;
            event.preventDefault();
            field.focus();
          }}
          onEscapeKeyDown={(event) => persistent && event.preventDefault()}
          onInteractOutside={(event) => persistent && event.preventDefault()}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-overlay outline-none',
            SIDES[side],
            slides && SLIDE,
            className,
          )}
        >
          {hideHeader ? (
            <Radix.Title className="sr-only">{title}</Radix.Title>
          ) : (
            <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 md:px-6">
              <div className="flex flex-col gap-2 pt-2">
                <Radix.Title className="text-h3 leading-tight font-bold tracking-[-0.02em]">
                  {title}
                </Radix.Title>
                {description && (
                  <Radix.Description className="text-muted-foreground">
                    {description}
                  </Radix.Description>
                )}
              </div>
              <Radix.Close
                aria-label="Close"
                className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-secondary"
              >
                <X className="size-5" aria-hidden />
              </Radix.Close>
            </div>
          )}
          <div className="flex-1 overflow-y-auto px-5 pb-5 md:px-6">{children}</div>
          {footer && <div className="border-t px-5 py-4 md:px-6">{footer}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Closes the surrounding overlay when its child is activated. */
export const OverlayClose = Radix.Close;
