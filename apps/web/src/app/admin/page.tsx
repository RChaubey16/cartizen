import type { Metadata } from 'next';
import { DashboardView } from '@/components/admin/dashboard-view';

export const metadata: Metadata = { title: 'Dashboard' };

/**
 * What needs attention in the shop.
 *
 * @returns The page.
 */
export default function DashboardPage() {
  return <DashboardView />;
}
