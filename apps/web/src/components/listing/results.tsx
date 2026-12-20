import type { CategoryNode, ProductListResponse } from '@cartizen/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { ProductTile } from '@/components/product/product-tile';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { categoryPath } from '@/lib/categories';
import { type Listing, listingHref } from '@/lib/listing';
import { ListingView } from './listing-view';

type ResultsProps = {
  listing: Listing;
  products: ProductListResponse;
  categories: CategoryNode[];
  parent: CategoryNode | null;
};

/**
 * The products of a listing, with its filters and pages.
 *
 * @param props - The listing, its products and the category tree.
 * @returns The results.
 */
export function Results({ listing, products, categories, parent }: ResultsProps) {
  const { items, page, pageSize, total } = products;
  return (
    <ListingView
      listing={listing}
      total={total}
      parent={parent}
      pagination={
        items.length > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            href={(number) => listingHref({ ...listing, page: number })}
          />
        )
      }
    >
      {items.length > 0 ? (
        items.map((product, index) => (
          <ProductTile
            key={product.id}
            product={product}
            category={categoryPath(categories, product.category.slug)
              .map((category) => category.name)
              .join(' · ')}
            priority={index < 2}
          />
        ))
      ) : (
        <div className="col-span-full">
          <EmptyState
            icon={Search}
            title={total > 0 ? 'No more products' : 'No products match these filters'}
            action={
              <Button asChild variant="outline">
                <Link
                  href={listingHref({
                    ...listing,
                    min: undefined,
                    max: undefined,
                    inStock: false,
                    page: 1,
                  })}
                  scroll={false}
                >
                  {total > 0 ? 'Back to the first page' : 'Clear filters'}
                </Link>
              </Button>
            }
          >
            {total > 0 ? 'This page is past the last one.' : 'Try a wider price range.'}
          </EmptyState>
        </div>
      )}
    </ListingView>
  );
}
