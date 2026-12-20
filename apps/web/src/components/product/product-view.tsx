'use client';

import { MAX_CART_LINE_QUANTITY, type ProductDetail } from '@cartizen/contracts';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Stepper } from '@/components/ui/stepper';
import { toastError } from '@/components/ui/toast';
import { useAddToCart } from '@/lib/api/cart';
import { setCartDrawer } from '@/lib/cart-drawer';
import { cn } from '@/lib/cn';
import { price, priceRange } from '@/lib/format';
import { useIsDesktop } from '@/lib/use-is-desktop';
import {
  choose,
  initialSelection,
  isColor,
  matching,
  selectedVariant,
  sortOptions,
} from '@/lib/variants';
import { Availability } from './availability';
import { Gallery } from './gallery';
import { OptionPicker } from './option-picker';

type ProductViewProps = {
  product: ProductDetail;
  /** A variant to open with. */
  variantId?: string | undefined;
  /** The name and rating, shown above the price. */
  children: ReactNode;
};

/**
 * The gallery and the buying panel. Price, stock and photos follow the chosen options.
 *
 * @param props - The product and its heading.
 * @returns The top of the product page.
 */
export function ProductView({ product, variantId, children }: ProductViewProps) {
  const { variants } = product;
  const router = useRouter();
  const options = useMemo(() => sortOptions(product.options), [product.options]);
  const [selection, setSelection] = useState(() => initialSelection(variants, options, variantId));
  const [quantity, setQuantity] = useState(1);
  const [barVisible, setBarVisible] = useState(false);
  const add = useAddToCart();
  const isDesktop = useIsDesktop();
  const picker = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);

  // On phones the buy bar takes over while the main button is out of view.
  useEffect(() => {
    const element = button.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) =>
      setBarVisible(entry ? !entry.isIntersecting : false),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const variant = selectedVariant(variants, options, selection);
  const missing = options.find((option) => selection[option.name] === undefined);
  const missingName = missing && (isColor(missing.name) ? 'colour' : missing.name);
  const allSoldOut = !product.inStock;
  const soldOut = allSoldOut || variant?.availability === 'OUT_OF_STOCK';
  const limit = Math.min(MAX_CART_LINE_QUANTITY, variant?.quantityRemaining ?? Infinity);
  const amount = Math.min(quantity, Math.max(1, limit));

  const colorName = options.find((option) => isColor(option.name))?.name;
  const color = colorName ? selection[colorName] : undefined;
  const { images, ownImages } = useMemo(() => {
    const ids = new Set(
      colorName && color ? matching(variants, { [colorName]: color }).map(({ id }) => id) : [],
    );
    const own = product.images.filter((image) => image.variantId && ids.has(image.variantId));
    const shared = product.images.filter((image) => image.variantId === null);
    const all = [...own, ...shared];
    return { images: all.length > 0 ? all : product.images, ownImages: own.length > 0 };
  }, [product.images, variants, colorName, color]);

  /**
   * Adds the chosen variant to the cart, or leads to the option that is still open.
   *
   * @returns Nothing; a toast tells how it went.
   */
  function buy(): void {
    if (!variant) {
      const index = options.findIndex((option) => selection[option.name] === undefined);
      const group = picker.current?.querySelectorAll('fieldset')[index];
      group?.scrollIntoView({ block: 'center' });
      group?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
      return;
    }
    add.mutate(
      { variantId: variant.id, quantity: amount },
      {
        onSuccess: () => {
          if (isDesktop) {
            setCartDrawer(true, variant.id);
            return;
          }
          toast.success('Added to cart', {
            description: [product.name, ...Object.values(selection)].join(' · '),
            action: { label: 'View cart', onClick: () => router.push('/cart') },
          });
        },
        onError: (error) => toastError('Couldn’t add to your cart', error, buy),
      },
    );
  }

  const shownPrice = variant ? price(variant.price) : priceRange(product.priceRange);
  const buyLabel = soldOut
    ? 'Out of stock'
    : variant
      ? 'Add to cart'
      : `Choose a ${missingName ?? 'variant'}`;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 xl:grid-cols-[1fr_416px]">
      <Gallery
        key={images[0]?.id}
        images={images}
        caption={ownImages && color ? `Images for ${color}` : undefined}
      />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          {children}
          <p className="num text-xl font-medium">{shownPrice}</p>
        </div>
        <div ref={picker} className="flex flex-col gap-6">
          {options.map((option) => (
            <OptionPicker
              key={option.name}
              option={option}
              options={options}
              variants={variants}
              images={product.images}
              selection={selection}
              onChoose={(name, value) => {
                setSelection(choose(variants, options, selection, name, value));
                setQuantity(1);
              }}
            />
          ))}
        </div>
        <div role="status" className="min-h-6">
          {allSoldOut || variant ? (
            <Availability
              availability={allSoldOut ? 'OUT_OF_STOCK' : (variant?.availability ?? 'OUT_OF_STOCK')}
              quantityRemaining={variant?.quantityRemaining ?? null}
              {...(allSoldOut && variants.length > 1
                ? { soldOutText: 'Out of stock in every option' }
                : {})}
            />
          ) : (
            <span className="text-[15px] font-medium text-muted-foreground">
              Choose a {missingName}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <div ref={button} className="flex items-center gap-3">
            <Stepper
              value={amount}
              max={limit}
              onChange={setQuantity}
              disabled={soldOut || !variant}
            />
            <Button
              size="lg"
              className="flex-1 px-4"
              disabled={soldOut}
              loading={add.isPending && 'Adding…'}
              onClick={buy}
            >
              {buyLabel}
            </Button>
          </div>
          {variant && !soldOut && amount >= limit && (
            <p className="text-[13px] text-muted-foreground">
              {limit < MAX_CART_LINE_QUANTITY
                ? `Only ${limit} left`
                : `Maximum ${MAX_CART_LINE_QUANTITY} per order`}
            </p>
          )}
        </div>
        <p className="tok text-[13px] text-muted-foreground">
          {variant && `SKU ${variant.sku} · `}Shipping free
        </p>
      </div>
      <div
        inert={!barVisible}
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-bar transition-transform duration-200 lg:hidden',
          !barVisible && 'translate-y-full shadow-none',
        )}
      >
        <div className="flex min-w-0 flex-col">
          <span className="num font-semibold">{shownPrice}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {options
              .map((option) => selection[option.name])
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <Button disabled={soldOut} loading={add.isPending && 'Adding…'} onClick={buy}>
          {buyLabel}
        </Button>
      </div>
    </div>
  );
}
