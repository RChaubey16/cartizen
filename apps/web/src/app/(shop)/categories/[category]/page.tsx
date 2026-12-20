import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Results } from '@/components/listing/results';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { getCategories, getProducts } from '@/lib/api/server';
import { categoryPath } from '@/lib/categories';
import { listingHref, listingQuery, parseListing } from '@/lib/listing';

type Props = PageProps<'/categories/[category]'>;

/**
 * Names the page after its category.
 *
 * @param props - The route parameters.
 * @returns The page's metadata.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = categoryPath(await getCategories(), (await params).category).at(-1);
  if (!category) return {};
  return {
    title: category.name,
    ...(category.description ? { description: category.description } : {}),
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

/**
 * The products of one category and everything below it.
 *
 * @param props - The route and query parameters.
 * @returns The page, or the 404 page for an unknown category.
 */
export default async function CategoryPage({ params, searchParams }: Props) {
  const { category: slug } = await params;
  const categories = await getCategories();
  const path = categoryPath(categories, slug);
  const parent = path[0];
  const category = path.at(-1);
  if (!parent || !category) notFound();
  const listing = parseListing(await searchParams, slug);
  const products = await getProducts(listingQuery(listing));

  return (
    <div className="page flex flex-col gap-4 pt-2 lg:gap-6 lg:pt-4">
      <Breadcrumbs
        items={path.map(({ name, slug: ancestor }) =>
          ancestor === slug ? { label: name } : { label: name, href: `/categories/${ancestor}` },
        )}
      />
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <div className="flex flex-col gap-2 lg:gap-3">
          <h1 className="text-h1 xl:text-[64px]">{category.name}</h1>
          {category.description && (
            <p className="max-w-xl text-[15px] text-muted-foreground lg:text-lg">
              {category.description}
            </p>
          )}
        </div>
        {parent.children.length > 0 && (
          <nav
            aria-label="Subcategories"
            className="-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 md:mx-0 md:px-0"
          >
            {[{ ...parent, name: 'All' }, ...parent.children].map((option, index) => (
              <Link
                key={option.id}
                href={listingHref({ ...listing, category: option.slug, page: 1 })}
                aria-current={option.slug === slug ? 'page' : undefined}
                className="group flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-[18px] text-[15px] font-medium hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground lg:h-10"
              >
                {option.name}
                {index > 0 && (
                  <span className="num text-muted-foreground group-aria-[current=page]:text-inherit">
                    {option.productCount}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <Results listing={listing} products={products} categories={categories} parent={parent} />
    </div>
  );
}
