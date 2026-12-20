import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const button = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-colors duration-[120ms] disabled:cursor-not-allowed [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground hover:bg-primary-hover disabled:bg-accent disabled:text-muted-foreground',
        outline:
          'border border-input hover:border-foreground active:bg-secondary disabled:border-border disabled:text-muted-foreground',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-accent disabled:text-muted-foreground',
        destructive:
          'border border-input text-destructive hover:border-destructive active:bg-destructive/10 disabled:border-border disabled:text-muted-foreground',
        ghost: 'hover:bg-secondary',
      },
      size: {
        sm: 'h-11 px-5 text-sm lg:h-9',
        md: 'h-12 px-7 text-base',
        lg: 'h-14 px-8 text-base',
        icon: 'size-11',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

/** The pill button's classes, for links that look like one. */
export const buttonClass = button;

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof button> & {
    /** Style the child element (e.g. a link) instead of rendering a button. */
    asChild?: boolean;
    /** Shows this text with a spinner and ignores clicks, e.g. "Adding…". */
    loading?: string | false | undefined;
  };

/**
 * The pill button. Use at most one primary button per view.
 *
 * @param props - Variant, size, loading text and the usual button attributes.
 * @returns The button.
 */
export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  children,
  onClick,
  ...props
}: ButtonProps) {
  const classes = cn(button({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type="button"
      {...props}
      className={classes}
      aria-disabled={loading ? true : undefined}
      // Stays focusable while loading, so keyboard users don't lose their place.
      onClick={loading ? (event) => event.preventDefault() : onClick}
    >
      {loading ? (
        <>
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          {loading}
        </>
      ) : (
        children
      )}
    </button>
  );
}
