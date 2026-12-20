'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as Radix } from 'radix-ui';
import { cn } from '@/lib/cn';

type SelectProps<T extends string> = {
  id?: string;
  /** Names the field when there is no visible label. */
  label?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Pill shape for toolbars; forms use the squarer field shape. */
  pill?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * A select field with a styled menu.
 *
 * @param props - The value, the options and what to do on change.
 * @returns The field.
 */
export function Select<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  pill = false,
  disabled = false,
  className,
}: SelectProps<T>) {
  return (
    <Radix.Root value={value} onValueChange={(next) => onChange(next as T)} disabled={disabled}>
      <Radix.Trigger
        id={id}
        aria-label={label}
        className={cn(
          'flex items-center justify-between gap-2 border border-input bg-background px-4 text-left hover:border-foreground disabled:bg-secondary disabled:text-muted-foreground',
          pill ? 'h-11 rounded-full text-[15px] font-medium' : 'h-12 w-full rounded-md',
          className,
        )}
      >
        <span className="truncate">
          <Radix.Value />
        </span>
        <Radix.Icon asChild>
          <ChevronDown className="size-5 shrink-0" aria-hidden />
        </Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          sideOffset={8}
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) animate-fade-in overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-float"
        >
          <Radix.Viewport className="p-1.5">
            {options.map((option) => (
              <Radix.Item
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-6 rounded-sm px-3 text-[15px] outline-none select-none data-highlighted:bg-secondary lg:min-h-10"
              >
                <Radix.ItemText>{option.label}</Radix.ItemText>
                <Radix.ItemIndicator>
                  <Check className="size-4" aria-hidden />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
