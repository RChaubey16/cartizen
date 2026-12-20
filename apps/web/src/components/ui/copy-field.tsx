'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { toastError } from './toast';

type CopyFieldProps = {
  value: string;
  /** Shown before the value, e.g. "Order". */
  label?: string;
  /** Says what is copied, for screen readers, e.g. "Copy order number". */
  action: string;
  /** Lets long values wrap instead of cutting them off. */
  wrap?: boolean;
};

/**
 * A value with a button that copies it.
 *
 * @param props - The value and its names.
 * @returns The field.
 */
export function CopyField({ value, label, action, wrap = false }: CopyFieldProps) {
  const [copied, setCopied] = useState(false);

  /**
   * Copies the value and says so for two seconds.
   *
   * @returns Resolves once the value is copied, or the failure is shown.
   */
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toastError('Couldn’t copy. Select the text instead.', error);
    }
  }

  return (
    <div className="flex min-h-13 max-w-full items-center gap-3 rounded-md bg-secondary py-2 pr-2 pl-4">
      {label && <span className="text-sm text-muted-foreground">{label}</span>}
      <span
        className={`tok min-w-0 flex-1 text-[15px] font-semibold ${wrap ? '[overflow-wrap:anywhere]' : 'truncate'}`}
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={action}
        className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-background px-3.5 text-sm font-medium hover:bg-accent lg:h-9"
      >
        {copied ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        {copied ? 'Copied' : 'Copy'}
      </button>
      <span role="status" className="sr-only">
        {copied && 'Copied'}
      </span>
    </div>
  );
}
