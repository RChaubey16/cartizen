import type { ProductDetail } from '@cartizen/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ProductView } from '@/components/product/product-view';
import { Reviews } from '@/components/product/reviews';
import { Stars } from '@/components/product/stars';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { ApiError } from '@/lib/api/error';
import { serverGet } from '@/lib/api/server';
import { count } from '@/lib/format';

type Props = PageProps<'/products/[slug]'>;

/**
 * Loads a product, once per page render. Shows the 404 page when it isn't public.
 *
 * @param slug - The product's slug.
 * @returns The product.
 */
const getProduct = cache(async (slug: string): Promise<ProductDetail> => {
  try {
    return await serverGet<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
});

/**
 * Describes the product to search engines and link previews.
 *
 * @param props - The route parameters.
 * @returns The page's metadata.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  const description = product.description.slice(0, 160);
  const image = product.images[0];
  return {
    title: product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      ...(image ? { images: [{ url: image.url, alt: image.altText }] } : {}),
    },
  };
}

/**
 * The product page. `?variant=` opens it with that variant chosen.
 *
 * @param props - The route and query parameters.
 * @returns The page.
 */
export default async function ProductPage({ params, searchParams }: Props) {
  const product = await getProduct((await params).slug);
  const { variant } = await searchParams;
  const { average, count: reviewCount } = product.rating;

  return (
    <div className="page flex max-w-[1440px] flex-col gap-10 lg:gap-24 lg:pt-4">
      <div className="flex flex-col gap-4 lg:gap-6">
        <div className="hidden lg:block">
          <Breadcrumbs
            items={product.breadcrumbs.map(({ name, slug }) => ({
              label: name,
              href: `/categories/${slug}`,
            }))}
          />
        </div>
        <ProductView
          key={product.id}
          product={product}
          variantId={typeof variant === 'string' ? variant : undefined}
        >
          <p className="text-muted-foreground">
            {product.breadcrumbs.map(({ name }) => name).join(' · ')}
          </p>
          <h1 className="text-2xl leading-[1.1] font-bold tracking-[-0.025em] break-words lg:text-[32px]">
            {product.name}
          </h1>
          {average === null ? (
            <p className="text-sm text-muted-foreground">No reviews yet</p>
          ) : (
            <a
              href="#reviews"
              aria-label={`Rated ${average.toFixed(1)} out of 5, read ${count(reviewCount, 'review')}`}
              className="num flex w-fit items-center gap-1.5 py-1 text-sm"
            >
              <Stars rating={average} />
              <span className="font-semibold">{average.toFixed(1)}</span>
              <span className="text-muted-foreground underline underline-offset-4">
                {count(reviewCount, 'review')}
              </span>
            </a>
          )}
        </ProductView>
      </div>
      <section className="grid gap-4 border-t pt-8 lg:grid-cols-12 lg:gap-6 lg:pt-12">
        <h2 className="text-h2 lg:col-span-4 xl:text-[40px]">About this product</h2>
        <p className="leading-relaxed break-words whitespace-pre-line lg:col-span-6 lg:col-start-6 lg:text-lg">
          {product.description}
        </p>
      </section>
      <Reviews productId={product.id} />
    </div>
  );
}
