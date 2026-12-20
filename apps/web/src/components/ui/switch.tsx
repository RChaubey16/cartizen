'use client';

import { Switch as Radix } from 'radix-ui';

type SwitchProps = {
  /** Says what it turns on, for screen readers. */
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/**
 * Turns something on or off at once, without a save button.
 *
 * @param props - The name, the state and what to do on change.
 * @returns The switch.
 */
export function Switch({ label, checked, disabled = false, onChange }: SwitchProps) {
  return (
    <Radix.Root
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      className="relative h-6 w-10 shrink-0 rounded-full bg-input transition-colors after:absolute after:-inset-2.5 disabled:opacity-50 data-[state=checked]:bg-primary"
    >
      <Radix.Thumb className="block size-5 translate-x-0.5 rounded-full bg-background transition-transform data-[state=checked]:translate-x-[18px]" />
    </Radix.Root>
  );
}
