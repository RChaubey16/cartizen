import type { ProductImage, ProductOption, ProductVariant } from '@cartizen/contracts';
import { cn } from '@/lib/cn';
import { isColor, matching, type Selection, type ValueState, valueState } from '@/lib/variants';
import { ProductImage as Picture } from './product-image';

/**
 * Puts a value's state into words.
 *
 * @param state - The state.
 * @returns The note under the value, or null when there is nothing to say.
 */
function note(state: ValueState): string | null {
  if (state.kind === 'low') return `${state.left} left`;
  if (state.kind === 'sold-out') return 'Sold out';
  return state.kind === 'not-made' ? 'Not made' : null;
}

type OptionPickerProps = {
  option: ProductOption;
  /** All options in display order. */
  options: ProductOption[];
  variants: ProductVariant[];
  images: ProductImage[];
  selection: Selection;
  onChoose: (name: string, value: string) => void;
};

/**
 * The values of one option. Values with their own photo are shown as thumbnails, all
 * others as text. Sold-out values can be chosen; values that don't exist can't.
 *
 * @param props - The option, the product's variants and images, and the current choice.
 * @returns The group of toggle buttons.
 */
export function OptionPicker({
  option,
  options,
  variants,
  images,
  selection,
  onChoose,
}: OptionPickerProps) {
  const chosen = selection[option.name];
  const label = isColor(option.name)
    ? 'Colour'
    : option.name.charAt(0).toUpperCase() + option.name.slice(1);
  const pictures = new Map(
    option.values.map((value) => {
      const ids = new Set(matching(variants, { [option.name]: value }).map(({ id }) => id));
      return [value, images.find((image) => image.variantId && ids.has(image.variantId))];
    }),
  );
  // Only the color changes how a product looks; a photo per size would repeat itself.
  const asPictures = isColor(option.name) && [...pictures.values()].every(Boolean);

  return (
    <fieldset>
      <legend className="mb-3 font-semibold">
        {label}
        {chosen && <span className="font-normal text-muted-foreground"> · {chosen}</span>}
      </legend>
      <div className={cn('gap-2', asPictures ? 'flex flex-wrap' : 'grid grid-cols-3')}>
        {option.values.map((value) => {
          const state = valueState(variants, options, selection, option.name, value);
          const text = note(state);
          const picture = asPictures ? pictures.get(value) : undefined;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={chosen === value}
              aria-label={text ? `${value}, ${text.toLowerCase()}` : value}
              disabled={state.kind === 'not-made'}
              onClick={() => onChoose(option.name, value)}
              className={cn(
                'relative flex flex-col items-center justify-center overflow-hidden rounded-sm border text-[15px] font-medium hover:border-foreground aria-pressed:border-foreground aria-pressed:ring-1 aria-pressed:ring-foreground aria-pressed:ring-inset',
                picture ? 'size-20' : 'min-h-[52px] px-2 py-1',
                state.kind === 'sold-out' && 'bg-muted text-muted-foreground',
                state.kind === 'not-made' &&
                  'cursor-not-allowed border-dashed border-input text-muted-foreground hover:border-input',
              )}
            >
              {picture ? (
                <>
                  <Picture
                    image={{ url: picture.url, altText: '' }}
                    sizes="80px"
                    className="absolute inset-0.5"
                  />
                  {state.kind === 'sold-out' && (
                    <span className="absolute inset-x-0.5 bottom-0.5 bg-background/90 text-[11px]">
                      Sold out
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className={cn(state.kind === 'sold-out' && 'line-through')}>{value}</span>
                  {text && (
                    <span className="num text-[11px] leading-tight text-muted-foreground">
                      {text}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
