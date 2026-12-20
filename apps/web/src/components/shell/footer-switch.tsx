'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Shows the full footer on the home page and a single row everywhere else.
 *
 * @param props - The full footer.
 * @returns The footer for this page.
 */
export function FooterSwitch({ children }: { children?: ReactNode }) {
  if (usePathname() === '/') return children;
  return (
    <footer className="mt-16 border-t lg:mt-24">
      <div className="page flex min-h-20 items-center justify-between gap-4 text-[13px] text-muted-foreground">
        <span className="text-xl font-extrabold tracking-[-0.045em] text-foreground">Cartizen</span>
        <span>
          <span className="hidden md:inline">© 2026 Cartizen · </span>
          <Link href="/agents" className="inline-block py-3 underline underline-offset-4">
            Connect an AI agent
          </Link>
        </span>
      </div>
    </footer>
  );
}
