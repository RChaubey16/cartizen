'use client';

import type { CategoryNode } from '@cartizen/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavigationMenu } from 'radix-ui';
import { categoryPath } from '@/lib/categories';

/**
 * The desktop category menu. A category's second level opens as a full-width panel, on
 * hover or with Enter.
 *
 * @param props - The category tree.
 * @returns The navigation, hidden below 1024 px.
 */
export function CategoryMenu({ categories }: { categories: CategoryNode[] }) {
  const slug = usePathname().match(/^\/categories\/([^/]+)/)?.[1];
  return (
    <NavigationMenu.Root
      aria-label="Categories"
      delayDuration={120}
      className="hidden lg:block [&>div]:!static"
    >
      <NavigationMenu.List className="flex items-center gap-4 text-sm font-medium xl:gap-7 xl:text-base">
        {categories.map((category) => (
          <NavigationMenu.Item key={category.id}>
            <NavigationMenu.Trigger
              data-current={slug !== undefined && categoryPath([category], slug).length > 0}
              className="data-[current=true]:underline flex h-11 items-center whitespace-nowrap underline-offset-8 hover:underline data-[state=open]:underline"
            >
              {category.name}
            </NavigationMenu.Trigger>
            <NavigationMenu.Content className="absolute inset-x-0 top-full animate-fade-in border-t bg-popover text-popover-foreground shadow-float">
              <div className="page grid grid-cols-12 gap-3 py-10">
                <div className="col-span-4 flex flex-col gap-2">
                  <span className="text-h2 leading-none font-extrabold tracking-[-0.035em]">
                    {category.name}
                  </span>
                  {category.description && (
                    <span className="max-w-xs font-normal text-muted-foreground">
                      {category.description}
                    </span>
                  )}
                </div>
                <ul className="col-span-8 flex flex-col gap-1">
                  {[{ ...category, name: `All ${category.name}` }, ...category.children].map(
                    (item) => (
                      <li key={item.id}>
                        <NavigationMenu.Link asChild>
                          <Link
                            href={`/categories/${item.slug}`}
                            className="inline-flex min-h-9 items-center text-lg underline-offset-4 hover:underline"
                          >
                            {item.name}
                          </Link>
                        </NavigationMenu.Link>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
    </NavigationMenu.Root>
  );
}
