'use client';

import type { ProductImage as Image } from '@cartizen/contracts';
import { useRef, useState } from 'react';
import { ProductImage } from './product-image';

type GalleryProps = {
  images: Image[];
  /** Shown on the photo when the images belong to one color. */
  caption?: string | undefined;
};

/**
 * The product's photos: thumbnails beside one large photo on desktop, a swipeable row on
 * phones. Render it with a new key when the images change, so it starts at the first one.
 *
 * @param props - The images in order.
 * @returns The gallery.
 */
export function Gallery({ images, caption }: GalleryProps) {
  const [current, setCurrent] = useState(0);
  const row = useRef<HTMLDivElement>(null);
  const several = images.length > 1;

  /**
   * Shows one photo.
   *
   * @param index - Its position.
   * @returns Nothing; the row scrolls to the photo.
   */
  function show(index: number): void {
    setCurrent(index);
    const element = row.current;
    element?.scrollTo({ left: index * element.clientWidth });
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[72px_1fr] lg:gap-6">
      {several && (
        <div role="group" aria-label="Product images" className="hidden flex-col gap-2 lg:flex">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              aria-label={`Image ${index + 1} of ${images.length}`}
              aria-pressed={index === current}
              onClick={() => show(index)}
              className="relative size-[72px] overflow-hidden rounded-sm aria-pressed:after:absolute aria-pressed:after:inset-0 aria-pressed:after:rounded-sm aria-pressed:after:border-2 aria-pressed:after:border-foreground"
            >
              <ProductImage
                image={{ url: image.url, altText: '' }}
                sizes="72px"
                className="size-full"
              />
            </button>
          ))}
        </div>
      )}
      <div className="relative -mx-5 md:mx-0 lg:col-start-2">
        <div
          ref={row}
          // Scrollable areas must be reachable by keyboard.
          tabIndex={several ? 0 : undefined}
          role="group"
          aria-label="Photos"
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            setCurrent(Math.round(scrollLeft / clientWidth));
          }}
          className="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto"
        >
          {(several ? images : [images[0] ?? null]).map((image, index) => (
            <ProductImage
              key={image?.id ?? 'none'}
              image={image}
              sizes="(min-width: 1024px) 55vw, 100vw"
              priority={index === 0}
              className="aspect-[4/5] w-full shrink-0 snap-center"
            />
          ))}
        </div>
        {several && (
          <span
            aria-hidden
            className="num absolute right-4 bottom-4 rounded-full bg-background px-3 py-1.5 text-[13px] font-medium lg:hidden"
          >
            {current + 1} / {images.length}
          </span>
        )}
        {caption && (
          <span className="absolute bottom-4 left-4 rounded-full bg-background px-3 py-1.5 text-[13px] font-medium">
            {caption}
          </span>
        )}
      </div>
    </div>
  );
}
