import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Cartizen admin' },
  robots: { index: false },
};

/**
 * The admin area.
 *
 * @param props - The page.
 * @returns The page in the admin frame.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
