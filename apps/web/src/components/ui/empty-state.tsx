import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  /** One next step, usually a button. */
  action?: ReactNode;
};

/**
 * Says what is missing and offers one next step. Also used for a section that failed to load.
 *
 * @param props - The icon, title, explanation and action.
 * @returns The panel.
 */
export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-md bg-muted px-6 py-12 text-center">
      <Icon className="size-7" strokeWidth={1.75} aria-hidden />
      <h2 className="text-h3 leading-tight tracking-[-0.02em]">{title}</h2>
      {children && <p className="max-w-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
