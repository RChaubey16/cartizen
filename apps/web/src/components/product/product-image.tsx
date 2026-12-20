import { ImageOff } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/cn';

/** Hosts our image optimizer may fetch from; any other https image is loaded as it is. */
const OPTIMIZED_IMAGE_HOSTS = new Set(['picsum.photos', 'fastly.picsum.photos']);

type ProductImageProps = {
  image: { url: string; altText: string } | null;
  /** How wide the image is shown, as for the HTML sizes attribute. */
  sizes: string;
  /** Set for the main image above the fold. */
  priority?: boolean;
  className?: string;
};

/**
 * A product photo that fills its box, on the light product ground. Without an image it
 * shows the same box with a note, so grids keep their rhythm.
 *
 * @param props - The image, its display width and extra classes (e.g. the aspect ratio).
 * @returns The image box.
 */
export function ProductImage({ image, sizes, priority = false, className }: ProductImageProps) {
  return (
    <div className={cn('relative overflow-hidden bg-product-ground', className)}>
      {image ? (
        <Image
          src={image.url}
          alt={image.altText}
          fill
          sizes={sizes}
          preload={priority}
          unoptimized={!OPTIMIZED_IMAGE_HOSTS.has(new URL(image.url).hostname)}
          className="object-cover"
        />
      ) : (
        // The ground stays light in both themes, so these colors don't follow the theme.
        <div className="flex size-full flex-col items-center justify-center gap-2 text-[13px] text-[#707072]">
          <ImageOff className="size-7" strokeWidth={1.5} aria-hidden />
          No image yet
        </div>
      )}
    </div>
  );
}
