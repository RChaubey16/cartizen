import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const KINDS = {
  info: { icon: Info, box: 'border-foreground', color: '' },
  warning: {
    icon: TriangleAlert,
    box: 'border-warning bg-warning-surface',
    color: 'text-warning',
  },
  error: {
    icon: CircleAlert,
    box: 'border-destructive bg-destructive/10',
    color: 'text-destructive',
  },
};

/**
 * A boxed message above the thing it is about. Warnings and errors are announced.
 *
 * @param props - How serious it is, and the message.
 * @returns The box.
 */
export function Notice({ kind, children }: { kind: keyof typeof KINDS; children: ReactNode }) {
  const { icon: Icon, box, color } = KINDS[kind];
  return (
    <div
      role={kind === 'info' ? undefined : 'alert'}
      className={cn('flex gap-3 rounded-md border px-4 py-3.5 text-[15px] leading-normal', box)}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', color)} aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
