import type { ProductSummary, RatingSummary } from '@cartizen/contracts';
import { Star } from 'lucide-react';
import Link from 'next/link';
import { priceRange } from '@/lib/format';
import { ProductImage } from './product-image';

/**
 * The compact rating under a product name.
 *
 * @param props - The average and the number of reviews.
 * @returns The rating, or "No reviews yet".
 */
export function TileRating({ rating }: { rating: RatingSummary }) {
  if (rating.average === null) {
    return <span className="text-[13px] text-muted-foreground md:text-sm">No reviews yet</span>;
  }
  const average = rating.average.toFixed(1);
  return (
    <span className="num flex items-center gap-1 text-[13px] text-muted-foreground md:text-sm">
      <Star className="size-3.5 fill-foreground text-foreground" aria-hidden />
      <span className="sr-only">{`Rated ${average} out of 5, ${rating.count} reviews`}</span>
      <span aria-hidden className="font-medium text-foreground">
        {average}
      </span>
      <span aria-hidden>({rating.count})</span>
    </span>
  );
}

type ProductTileProps = {
  product: ProductSummary;
  /** The category line, e.g. "Footwear · Sneakers". */
  category: string;
  sizes?: string;
  priority?: boolean;
};

/**
 * A product in a grid: one link with image, name, category, price and rating. The second
 * image fades in on hover.
 *
 * @param props - The product, its category line, and how wide the tile is shown.
 * @returns The tile.
 */
export function ProductTile({
  product,
  category,
  sizes = '(min-width: 1440px) 25vw, (min-width: 768px) 33vw, 50vw',
  priority = false,
}: ProductTileProps) {
  const { image, hoverImage } = product;
  return (
    <Link href={`/products/${product.slug}`} className="group flex flex-col gap-3">
      <div className="relative">
        <ProductImage
          image={image && { url: image.url, altText: '' }}
          sizes={sizes}
          priority={priority}
          className="aspect-square"
        />
        {hoverImage && (
          <ProductImage
            image={{ url: hoverImage.url, altText: '' }}
            sizes={sizes}
            className="!absolute inset-0 hidden opacity-0 transition-opacity duration-200 [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100 motion-reduce:!hidden"
          />
        )}
        {!product.inStock && (
          <span className="absolute top-3 left-3 rounded-full bg-background px-2.5 py-1 text-xs font-semibold">
            Out of stock
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 text-[15px] md:text-base">
        <span className="line-clamp-2 leading-[1.4] font-medium underline-offset-4 group-hover:underline">
          {product.name}
        </span>
        <span className="text-muted-foreground">{category}</span>
        <span className="num mt-0.5 font-medium">{priceRange(product.priceRange)}</span>
        <TileRating rating={product.rating} />
      </div>
    </Link>
  );
}
