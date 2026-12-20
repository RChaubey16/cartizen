import { AuditLogQuerySchema } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { AuditView } from '@/components/admin/audit-view';

export const metadata: Metadata = { title: 'Audit log' };

/**
 * Who changed what, with the filters in the address. Filters that make no sense are ignored.
 *
 * @param props - The query.
 * @returns The page.
 */
export default async function AuditPage({ searchParams }: PageProps<'/admin/audit-log'>) {
  const query = AuditLogQuerySchema.safeParse(await searchParams);
  return <AuditView query={query.data ?? AuditLogQuerySchema.parse({})} />;
}
