import type { ReactNode } from 'react';

/**
 * The heading of an account page.
 *
 * @param props - The title, a line below it, and the page's main action.
 * @returns The heading.
 */
export function AccountHeading({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-2">
        <h1 className="text-h1 lg:text-5xl">{title}</h1>
        {children && <p className="num text-[15px] text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}
