import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { pageNumbers } from '@/lib/listing';

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  /** Builds the address of a page. Only usable from server components. */
  href: (page: number) => string;
};

/**
 * A link to the previous or next page, shown as plain text when there is none.
 *
 * @param props - The address, or null at either end, and the content.
 * @returns The link or its disabled twin.
 */
function Step({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: ReactNode;
}) {
  const classes =
    'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-secondary font-medium md:bg-transparent md:px-3 md:text-[15px]';
  if (!href) {
    return (
      <span aria-disabled className={cn(classes, 'text-muted-foreground opacity-50')}>
        <span className="sr-only md:hidden">{label}</span>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(classes, 'hover:bg-accent md:hover:bg-secondary')}
    >
      {children}
    </Link>
  );
}

/**
 * Moves between pages of results: numbers from 768 px, a compact pager on phones.
 *
 * @param props - The current page, the totals and how to build a page's address.
 * @returns The result range and the page links.
 */
export function Pagination({ page, pageSize, total, href }: PaginationProps) {
  const pages = Math.ceil(total / pageSize);
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  return (
    <div className="flex items-center justify-between gap-4 pt-6 md:border-t">
      <p className="num hidden text-[15px] text-muted-foreground md:block">
        Showing {first}–{Math.min(page * pageSize, total)} of {total}
      </p>
      {pages > 1 && (
        <nav
          aria-label="Pages"
          className="flex flex-1 items-center justify-between gap-1 md:flex-none"
        >
          <Step href={page > 1 ? href(page - 1) : null} label="Previous page">
            <ChevronLeft className="size-4" aria-hidden />
            <span className="hidden md:inline">Previous</span>
          </Step>
          <span className="num text-[15px] font-medium md:hidden">
            Page {page} of {pages}
          </span>
          <ul className="hidden items-center gap-1 md:flex">
            {pageNumbers(page, pages).map((number, index) =>
              number === null ? (
                <li key={`gap-${index}`} aria-hidden className="w-8 text-center">
                  …
                </li>
              ) : (
                <li key={number}>
                  <Link
                    href={href(number)}
                    aria-label={`Page ${number}`}
                    aria-current={number === page ? 'page' : undefined}
                    className="num flex size-11 items-center justify-center rounded-full text-[15px] font-medium hover:bg-secondary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
                  >
                    {number}
                  </Link>
                </li>
              ),
            )}
          </ul>
          <Step href={page < pages ? href(page + 1) : null} label="Next page">
            <span className="hidden md:inline">Next</span>
            <ChevronRight className="size-4" aria-hidden />
          </Step>
        </nav>
      )}
    </div>
  );
}
