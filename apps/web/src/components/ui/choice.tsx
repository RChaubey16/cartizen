import { Check } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ChoiceProps = Omit<ComponentProps<'input'>, 'type'> & {
  type: 'checkbox' | 'radio';
  children: ReactNode;
};

/**
 * A checkbox or radio button with its label, in a row that is easy to tap.
 *
 * @param props - The kind, the label and the usual input attributes.
 * @returns The labelled control.
 */
export function Choice({ type, children, className, ...props }: ChoiceProps) {
  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] has-disabled:cursor-not-allowed has-disabled:text-muted-foreground lg:min-h-10',
        className,
      )}
    >
      <span className="relative flex size-5 shrink-0">
        <input
          type={type}
          {...props}
          className={cn(
            'peer size-5 cursor-pointer appearance-none border-[1.5px] border-input checked:border-primary disabled:cursor-not-allowed disabled:border-border',
            type === 'radio'
              ? 'rounded-full checked:border-[6px]'
              : 'rounded-sm checked:bg-primary',
          )}
        />
        {type === 'checkbox' && (
          <Check
            aria-hidden
            strokeWidth={3}
            className="pointer-events-none absolute inset-1 hidden size-3 text-primary-foreground peer-checked:block"
          />
        )}
      </span>
      {children}
    </label>
  );
}
