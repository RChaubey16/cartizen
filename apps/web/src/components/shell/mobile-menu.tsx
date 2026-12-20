'use client';

import type { CategoryNode } from '@cartizen/contracts';
import { Menu } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Overlay, OverlayClose } from '@/components/ui/overlay';
import { useUser } from '@/lib/api/queries';
import { CategoryLinks } from './category-links';

/**
 * The menu drawer for phones and tablets: categories, then account links.
 *
 * @param props - The category tree.
 * @returns The menu button with its drawer, hidden from 1024 px.
 */
export function MobileMenu({ categories }: { categories: CategoryNode[] }) {
  const { data: user } = useUser();
  const links = [
    user ? { href: '/account/profile', label: 'Account' } : { href: '/sign-in', label: 'Sign in' },
    { href: '/account/orders', label: 'Orders' },
    { href: '/agents', label: 'Connect an AI agent' },
  ];
  return (
    <Overlay
      side="left"
      title="Menu"
      trigger={
        <Button variant="ghost" size="icon" aria-label="Open menu" className="lg:hidden">
          <Menu className="size-5" aria-hidden />
        </Button>
      }
    >
      <nav aria-label="Menu" className="flex flex-col gap-6">
        <CategoryLinks categories={categories} nested />
        <ul>
          {links.map((link) => (
            <li key={link.href}>
              <OverlayClose asChild>
                <Link href={link.href} className="flex min-h-11 items-center font-medium">
                  {link.label}
                </Link>
              </OverlayClose>
            </li>
          ))}
        </ul>
      </nav>
    </Overlay>
  );
}
