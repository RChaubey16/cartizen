import type { CategoryNode } from '@cartizen/contracts';
import Link from 'next/link';
import { OverlayClose } from '@/components/ui/overlay';

/**
 * The categories as large links inside a menu or search overlay, which closes on use.
 *
 * @param props - The category tree, and whether to show the second level.
 * @returns The list.
 */
export function CategoryLinks({
  categories,
  nested = false,
}: {
  categories: CategoryNode[];
  nested?: boolean;
}) {
  return (
    <ul className="flex flex-col">
      {categories.map((category) => (
        <li key={category.id} className="border-b py-2">
          <OverlayClose asChild>
            <Link
              href={`/categories/${category.slug}`}
              className="flex min-h-11 items-center text-[22px] font-extrabold tracking-[-0.035em]"
            >
              {category.name}
            </Link>
          </OverlayClose>
          {nested && (
            <ul>
              {category.children.map((child) => (
                <li key={child.id}>
                  <OverlayClose asChild>
                    <Link
                      href={`/categories/${child.slug}`}
                      className="flex min-h-11 items-center text-muted-foreground"
                    >
                      {child.name}
                    </Link>
                  </OverlayClose>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
