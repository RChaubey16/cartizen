'use client';

import type { AuditLogEntry, AuditLogQuery } from '@cartizen/contracts';
import { ChevronRight, FileText } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { ROWS_PER_PAGE, useAuditLog } from '@/lib/api/admin';
import { AUDIT_TYPES, auditSummary, auditTitle } from '@/lib/audit';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { useQueryState } from '@/lib/use-query-state';
import { AdminPage, AgentBadge, SMALL_FIELD, Who } from './parts';

const ALL = 'all';

/**
 * One entry; opening it shows everything that was recorded.
 *
 * @param props - The entry.
 * @returns The row.
 */
function Entry({ entry }: { entry: AuditLogEntry }) {
  const details = {
    action: entry.action,
    [entry.entityType]: entry.entityId,
    ...(entry.agent && entry.actor ? { user: `${entry.actor.name} (${entry.actor.email})` } : {}),
    ...entry.metadata,
    ...(entry.requestId ? { request: entry.requestId } : {}),
  };
  return (
    <li className="border-b">
      <details className="group">
        <summary className="grid min-h-13 list-none grid-cols-[1rem_1fr_auto] items-start gap-x-3 gap-y-1 py-3 hover:bg-muted lg:grid-cols-[1rem_1.2fr_2fr_1fr_10rem] [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="mt-0.5 size-4 transition-transform group-open:rotate-90"
            aria-hidden
          />
          <span className="font-semibold">{auditTitle(entry)}</span>
          <span className="num text-right text-muted-foreground lg:order-last">
            {dateTime(entry.createdAt)}
          </span>
          <span className="col-start-2 flex min-w-0 flex-col break-words lg:col-start-auto">
            {entry.entityLabel}
            <span className="text-[13px] text-muted-foreground">{auditSummary(entry)}</span>
          </span>
          <span className="col-start-2 lg:col-start-auto">
            <Who actor={entry.actor} agent={entry.agent} />
          </span>
        </summary>
        <dl className="num mb-3 ml-7 flex flex-col gap-1 rounded-md bg-secondary p-4 text-[13px]">
          {Object.entries(details).map(([name, value]) => (
            <div key={name} className="flex gap-1.5">
              <dt className="shrink-0 text-muted-foreground">{name}:</dt>
              <dd className="min-w-0 break-all">
                {typeof value === 'string' ? value : JSON.stringify(value)}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}

/**
 * The audit log with its filters.
 *
 * @param props - The filters from the address.
 * @returns The page.
 */
export function AuditView({ query: { entityType, byAgent, page } }: { query: AuditLogQuery }) {
  const { href, set } = useQueryState();
  const { data, error, refetch, isPlaceholderData } = useAuditLog({
    entityType,
    byAgent: byAgent === undefined ? undefined : String(byAgent),
    page,
    pageSize: ROWS_PER_PAGE,
  });
  return (
    <AdminPage title="Audit log">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            label="Type"
            className={`${SMALL_FIELD} w-48`}
            value={entityType ?? ALL}
            onChange={(value) => set({ entityType: value === ALL ? undefined : value })}
            options={[
              { value: ALL, label: 'All types' },
              ...Object.entries(AUDIT_TYPES).map(([value, label]) => ({ value, label })),
            ]}
          />
          <Select
            label="Done by"
            className={`${SMALL_FIELD} w-48`}
            value={byAgent === undefined ? ALL : String(byAgent)}
            onChange={(value) => set({ byAgent: value === ALL ? undefined : value })}
            options={[
              { value: ALL, label: 'Anyone' },
              { value: 'true', label: 'AI agents' },
              { value: 'false', label: 'People and the system' },
            ]}
          />
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground lg:ml-auto">
            <AgentBadge />
            marks entries made by an AI agent, with its token’s name
          </span>
        </div>
        {!data ? (
          <LoadState what="The audit log" error={error} onRetry={refetch} rows="h-12" />
        ) : data.items.length > 0 ? (
          <div aria-busy={isPlaceholderData} className={cn(isPlaceholderData && 'opacity-50')}>
            <ul className="border-t border-foreground">
              {data.items.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
            <Pagination
              page={page}
              pageSize={ROWS_PER_PAGE}
              total={data.total}
              href={(target) => href({ page: String(target) })}
            />
          </div>
        ) : (
          <EmptyState icon={FileText} title="No entries match" />
        )}
      </div>
    </AdminPage>
  );
}
