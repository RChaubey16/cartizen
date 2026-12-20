'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

type StepperProps = {
  value: number;
  max: number;
  onChange: (value: number) => void;
  /** Names the group, e.g. "Quantity of Retro Trainer". */
  label?: string;
  compact?: boolean;
  disabled?: boolean;
};

/**
 * Changes a quantity one at a time, from 1 up to the limit.
 *
 * @param props - The quantity, its limit and what to do on change.
 * @returns The stepper.
 */
export function Stepper({
  value,
  max,
  onChange,
  label = 'Quantity',
  compact = false,
  disabled = false,
}: StepperProps) {
  const button =
    'flex size-11 items-center justify-center rounded-full hover:bg-secondary disabled:cursor-not-allowed disabled:bg-transparent disabled:opacity-35';
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex shrink-0 items-center rounded-full border border-input',
        compact ? 'h-11' : 'h-14 px-1',
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span aria-live="polite" className="num min-w-7 text-center font-semibold">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
