import Link from 'next/link';

type Crumb = { label: string; href?: string };

/**
 * The path to the current page.
 *
 * @param props - The steps after "Home"; a step without an address is the current page.
 * @returns The breadcrumb navigation.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted-foreground md:text-sm">
      <ol className="flex flex-wrap items-center gap-x-2">
        {[{ label: 'Home', href: '/' } as Crumb, ...items].map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden>/</span>}
            {item.href ? (
              <Link
                href={item.href}
                className="py-2 underline underline-offset-4 hover:text-foreground"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
