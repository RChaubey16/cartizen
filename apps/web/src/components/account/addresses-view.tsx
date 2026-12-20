'use client';

import { type Address, MAX_ADDRESSES_PER_USER } from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, MapPin, Plus } from 'lucide-react';
import { AddressForm } from '@/components/address/address-form';
import { AddressText } from '@/components/address/address-text';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { queryKeys, useAddresses } from '@/lib/api/queries';
import { cn } from '@/lib/cn';
import { AccountHeading } from './account-heading';

const LINK = 'min-h-11 text-sm font-medium underline underline-offset-4 hover:no-underline';

/**
 * A saved address with what can be done to it.
 *
 * @param props - The address.
 * @returns The card.
 */
function AddressCard({ address }: { address: Address }) {
  const queryClient = useQueryClient();
  const name = address.label ?? 'Address';
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
  const makeDefault = useMutation({
    mutationFn: () => api('PATCH', `/me/addresses/${address.id}`, { isDefault: true }),
    onSuccess: refresh,
    onError: (error) => toastError('Couldn’t change your default address', error),
  });
  const remove = useMutation({
    mutationFn: () => api('DELETE', `/me/addresses/${address.id}`),
    onSuccess: refresh,
    onError: (error) => toastError('Couldn’t delete the address', error),
  });
  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-md border p-5',
        address.isDefault && 'border-foreground',
      )}
    >
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="truncate text-base font-semibold tracking-normal">{name}</h2>
        {address.isDefault && (
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-primary px-2.5 text-[13px] font-semibold text-primary-foreground">
            <Check className="size-3.5" aria-hidden />
            Default
          </span>
        )}
      </div>
      <AddressText address={address} />
      <div className="mt-auto flex flex-wrap gap-x-5 border-t pt-2">
        <AddressForm
          address={address}
          trigger={
            <button type="button" className={LINK} aria-label={`Edit ${name}`}>
              Edit
            </button>
          }
        />
        <ConfirmDialog
          trigger={
            <button type="button" className={LINK} aria-label={`Delete ${name}`}>
              Delete
            </button>
          }
          title={`Delete “${name}”?`}
          description="Orders you already placed keep their address."
          cancelLabel="Keep address"
          confirmLabel="Delete address"
          busyLabel="Deleting…"
          onConfirm={() => remove.mutateAsync()}
        />
        {!address.isDefault && (
          <button
            type="button"
            className={LINK}
            disabled={makeDefault.isPending}
            aria-label={`Make ${name} the default`}
            onClick={() => makeDefault.mutate()}
          >
            {makeDefault.isPending ? 'Saving…' : 'Make default'}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * The addresses page's content.
 *
 * @returns The saved addresses.
 */
export function AddressesView() {
  const { data: addresses, error, refetch } = useAddresses();
  const add = (
    <AddressForm
      trigger={
        <Button disabled={(addresses?.length ?? 0) >= MAX_ADDRESSES_PER_USER}>
          <Plus className="size-4" aria-hidden />
          Add address
        </Button>
      }
    />
  );
  const some = addresses && addresses.length > 0;
  return (
    <>
      <AccountHeading title="Addresses" action={some && add}>
        {some && `${addresses.length} of ${MAX_ADDRESSES_PER_USER} addresses`}
      </AccountHeading>
      {!addresses ? (
        <LoadState what="Your addresses" error={error} onRetry={refetch} rows="h-44" />
      ) : some ? (
        <ul className="grid gap-3 md:grid-cols-2 md:gap-4">
          {addresses.map((address) => (
            <AddressCard key={address.id} address={address} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={MapPin} title="No saved addresses" action={add}>
          Save one to check out faster.
        </EmptyState>
      )}
      <p className="text-sm text-muted-foreground">
        Your default address is chosen first at checkout and on agent checkouts. Agents never see
        your addresses.
      </p>
    </>
  );
}
