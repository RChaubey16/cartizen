'use client';

import { Laptop, Search } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { inputClass } from '@/components/ui/field';
import { cn } from '@/lib/cn';

/** A link inside a table or card. */
export const LINK = 'font-medium underline underline-offset-4 hover:no-underline';

/** The smaller fields of the admin area. */
export const SMALL_FIELD = 'h-11 px-3.5 text-sm lg:h-9';

type AdminPageProps = {
  title: ReactNode;
  /** The way back, above the title. */
  trail?: { href?: string; label: string }[];
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

/**
 * An admin page: the heading row with its main action, then the content.
 *
 * @param props - The heading's parts and the content.
 * @returns The page.
 */
export function AdminPage({ title, trail, meta, action, children }: AdminPageProps) {
  return (
    <>
      <header className="flex min-h-20 flex-wrap items-end justify-between gap-4 border-b px-4 py-5 md:px-6 lg:px-8">
        <div className="flex min-w-0 flex-col gap-1">
          {trail && (
            <nav aria-label="Breadcrumb" className="text-[13px] text-muted-foreground">
              <ol className="flex flex-wrap">
                {trail.map(({ href, label }, index) => (
                  <li key={label}>
                    {index > 0 && (
                      <span aria-hidden className="px-1">
                        /
                      </span>
                    )}
                    {href ? (
                      <Link href={href} className="underline underline-offset-4">
                        {label}
                      </Link>
                    ) : (
                      label
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl leading-tight break-words lg:text-[32px]">
            {title}
          </h1>
          {meta && <p className="num text-muted-foreground">{meta}</p>}
        </div>
        {action}
      </header>
      <div className="px-4 py-6 md:px-6 lg:px-8">{children}</div>
    </>
  );
}

/**
 * A bordered box with a title.
 *
 * @param props - The title, something beside it, and the content.
 * @returns The box.
 */
export function Card({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-md border p-4 lg:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-base leading-tight font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export type Column<T> = {
  header: string;
  /** Aligns numbers to the right. */
  right?: boolean;
  /** Hides the column below 1024 px. */
  wide?: boolean;
  cell: (row: T) => ReactNode;
};

/**
 * A table of records. It scrolls sideways when the screen is too narrow.
 *
 * @param props - What it lists, the columns, the rows, and whether newer rows are loading.
 * @returns The table.
 */
export function DataTable<T extends { id: string }>({
  caption,
  columns,
  rows,
  busy = false,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  busy?: boolean;
}) {
  const classes = (column: Column<T>) =>
    cn(
      'px-2.5 first:pl-0 last:pr-0',
      column.right && 'text-right',
      column.wide && 'hidden lg:table-cell',
    );
  return (
    <div className="relative overflow-x-auto" aria-busy={busy}>
      <table className={cn('num w-full text-left', busy && 'opacity-50')}>
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-foreground text-[13px] text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cn('h-10 font-semibold whitespace-nowrap', classes(column))}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="h-13 border-b last:border-0">
              {columns.map((column) => (
                <td key={column.header} className={cn('py-2', classes(column))}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A search field that applies shortly after typing stops.
 *
 * @param props - Its name, the text in use and what to do with a new one.
 * @returns The field.
 */
export function SearchField({
  label,
  value,
  onSearch,
}: {
  label: string;
  value: string;
  onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });
  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => latest.current(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <div className="relative w-full lg:w-80">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
        aria-hidden
      />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={200}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={cn(inputClass, SMALL_FIELD, 'pl-10')}
      />
    </div>
  );
}

/**
 * Who did something; marks AI agents.
 *
 * @param props - The person and the agent, as the audit log gives them.
 * @returns The name.
 */
export function Who({
  actor,
  agent,
}: {
  actor: { name: string } | null;
  agent?: { name: string } | null;
}) {
  if (!agent) return actor?.name ?? 'System';
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {agent.name}
      <AgentBadge />
    </span>
  );
}

/**
 * Marks something as done by an AI agent.
 *
 * @returns The badge.
 */
export function AgentBadge() {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-primary px-2.5 text-[13px] font-semibold text-primary-foreground">
      <Laptop className="size-3.5" aria-hidden />
      Agent
    </span>
  );
}
