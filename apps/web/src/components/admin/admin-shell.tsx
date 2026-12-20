'use client';

import { FileText, House, Layers, LockKeyhole, Package, Tag } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { useAdminOrders } from '@/lib/api/admin';
import { useUser } from '@/lib/api/queries';
import { signInHref } from '@/lib/return-path';

const LINKS = [
  { href: '/admin', label: 'Dashboard', icon: House },
  { href: '/admin/products', label: 'Products', icon: Tag },
  { href: '/admin/categories', label: 'Categories', icon: Layers },
  { href: '/admin/orders', label: 'Orders', icon: Package },
  { href: '/admin/audit-log', label: 'Audit log', icon: FileText },
];

/**
 * The admin menu: icons with names from 1024 px, only icons below it.
 *
 * @param props - The admin's name.
 * @returns The sidebar.
 */
function Sidebar({ name }: { name: string }) {
  const pathname = usePathname();
  const { data: paid } = useAdminOrders({ status: 'PAID', pageSize: 1 });
  return (
    <div className="sticky top-0 flex h-dvh w-14 shrink-0 flex-col overflow-y-auto bg-secondary p-1.5 md:w-17 md:p-3 lg:w-[232px]">
      <Link
        href="/admin"
        className="flex min-h-11 items-center justify-center text-xl font-extrabold tracking-[-0.045em] lg:justify-start lg:px-2.5"
      >
        <span aria-hidden className="lg:hidden">
          C
        </span>
        <span className="sr-only lg:not-sr-only">
          Cartizen{' '}
          <span className="text-[13px] font-medium tracking-normal text-muted-foreground">
            Admin
          </span>
        </span>
      </Link>
      <nav aria-label="Admin" className="pt-3">
        <ul className="flex flex-col gap-0.5">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const current =
              href === '/admin'
                ? pathname === href
                : pathname.startsWith(href) ||
                  (href === '/admin/products' && pathname.startsWith('/admin/variants'));
            const badge = href === '/admin/orders' && paid ? paid.total : 0;
            return (
              <li key={href}>
                <Link
                  href={href}
                  title={label}
                  aria-current={current ? 'page' : undefined}
                  className="group flex min-h-11 items-center justify-center gap-3 rounded-md font-medium hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground lg:min-h-9 lg:justify-start lg:px-2.5"
                >
                  <Icon className="size-[18px] shrink-0" aria-hidden />
                  <span className="sr-only lg:not-sr-only lg:flex-1">{label}</span>
                  {badge > 0 && (
                    <span className="num hidden rounded-full bg-accent px-2 text-[13px] font-semibold group-aria-[current=page]:bg-background group-aria-[current=page]:text-foreground lg:block">
                      {badge}
                      <span className="sr-only"> to fulfil</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 border-t pt-3 text-[13px] text-muted-foreground lg:px-2.5">
        <span className="hidden truncate lg:block">{name} · admin</span>
        <Link
          href="/"
          className="flex min-h-11 items-center justify-center text-center underline underline-offset-4 lg:min-h-8 lg:justify-start"
        >
          <span className="hidden lg:inline">View the shop</span>
          <span className="lg:hidden">Shop</span>
        </Link>
      </div>
    </div>
  );
}

/**
 * The frame around every admin page. It only hides the screens from others: the API itself
 * refuses anyone who isn't an administrator.
 *
 * @param props - The page.
 * @returns The sidebar and the page, or a note that the area is for administrators.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const { data: user, error, refetch } = useUser();
  if (!user) {
    return (
      <main className="page py-24">
        {user === null ? (
          <Button asChild>
            <Link href={signInHref('/admin')}>Sign in</Link>
          </Button>
        ) : (
          <LoadState what="The admin area" error={error} onRetry={refetch} />
        )}
      </main>
    );
  }
  if (user.role !== 'ADMIN') {
    return (
      <main className="page flex flex-col items-start gap-4 py-24">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <LockKeyhole className="size-4" aria-hidden />
          Administrators only
        </span>
        <h1 className="text-h1">This area is for administrators</h1>
        <p className="max-w-md text-muted-foreground">
          You’re signed in as {user.email}, which isn’t an admin account.
        </p>
        <Button asChild>
          <Link href="/">Back to the shop</Link>
        </Button>
      </main>
    );
  }
  return (
    <div className="flex min-h-dvh text-sm">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-5 py-3 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <Sidebar name={user.name} />
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        {children}
      </main>
    </div>
  );
}
