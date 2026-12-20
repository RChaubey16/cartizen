'use client';

import type { Address } from '@cartizen/contracts';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useAddresses } from '@/lib/api/queries';
import { AddressForm } from './address-form';
import { AddressText } from './address-text';

type AddressPickerProps = {
  /** The chosen address; the default one is used until something is chosen. */
  value: string | undefined;
  onChange: (id: string) => void;
};

/**
 * Finds the address in use: the chosen one, or else the first, which is the default.
 *
 * @param addresses - The saved addresses.
 * @param chosen - The id that was picked, if any.
 * @returns The address, or undefined when none is saved.
 */
export function addressInUse(
  addresses: Address[] | undefined,
  chosen: string | undefined,
): Address | undefined {
  return addresses?.find((address) => address.id === chosen) ?? addresses?.[0];
}

/**
 * Chooses a delivery address, or adds one. Whole cards can be pressed.
 *
 * @param props - The choice and what to do on change.
 * @returns The address cards.
 */
export function AddressPicker({ value, onChange }: AddressPickerProps) {
  const { data: addresses, error, refetch } = useAddresses();
  if (error && !addresses) {
    return (
      <EmptyState
        icon={Plus}
        title="Your addresses didn’t load"
        action={
          <Button variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!addresses) {
    return (
      <div role="status" className="grid gap-3 md:grid-cols-2">
        <span className="sr-only">Loading addresses</span>
        <Skeleton className="h-36 rounded-md" />
        <Skeleton className="h-36 rounded-md" />
      </div>
    );
  }
  const selected = addressInUse(addresses, value);
  return (
    <div className="flex flex-col items-start gap-4">
      {addresses.length === 0 && (
        <p className="text-muted-foreground">You have no saved addresses yet.</p>
      )}
      <fieldset className="grid w-full gap-2 md:grid-cols-2 md:gap-3">
        <legend className="sr-only">Delivery address</legend>
        {addresses.map((address) => (
          <label
            key={address.id}
            className="flex cursor-pointer gap-3 rounded-md border p-4 hover:border-foreground has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-checked:ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 md:p-5"
          >
            <input
              type="radio"
              name="address"
              checked={address.id === selected?.id}
              onChange={() => onChange(address.id)}
              className="size-5 shrink-0 appearance-none rounded-full border-[1.5px] border-input outline-none checked:border-[6px] checked:border-primary"
            />
            <span className="min-w-0">
              <span className="text-[15px] font-semibold">
                {address.label ?? 'Address'}
                {address.isDefault && (
                  <span className="font-normal text-muted-foreground"> · Default</span>
                )}
              </span>
              <AddressText address={address} />
            </span>
          </label>
        ))}
      </fieldset>
      <AddressForm
        trigger={
          <Button variant={addresses.length === 0 ? 'outline' : 'secondary'} className="h-11 px-5">
            <Plus className="size-4" aria-hidden />
            Add {addresses.length === 0 ? 'an' : 'a new'} address
          </Button>
        }
        onSaved={(address) => onChange(address.id)}
      />
    </div>
  );
}
