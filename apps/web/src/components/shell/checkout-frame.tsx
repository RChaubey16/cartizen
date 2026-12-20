import { Lock } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FooterSwitch } from './footer-switch';

/**
 * A quieter frame for checking out and paying, without ways to wander off.
 *
 * @param props - What is happening, e.g. "Payment", or something else for that corner, and the page.
 * @returns The page between a short header and the small footer.
 */
export function CheckoutFrame({
  label,
  aside,
  children,
}: {
  label?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="page flex h-14 items-center justify-between lg:h-16">
          <Link href="/" className="text-[22px] font-extrabold tracking-[-0.045em] lg:text-2xl">
            Cartizen
          </Link>
          {aside ?? (
            <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Lock className="size-4" aria-hidden />
              {label}
            </span>
          )}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <FooterSwitch />
    </div>
  );
}
