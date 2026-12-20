'use client';

import { type Address, CreateAddressRequestSchema } from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Overlay } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queries';
import { countryName } from './address-text';

const COUNTRIES = 'IN AE AU BD BT CA DE FR GB LK NP NZ SG US'.split(' ');

/** The API's rules, plus India's postal code format. */
const FormSchema = CreateAddressRequestSchema.superRefine(({ country, postalCode }, context) => {
  if (country === 'IN' && !/^\d{6}$/.test(postalCode)) {
    context.addIssue({ code: 'custom', path: ['postalCode'], message: 'must be 6 digits' });
  }
});
type Input = z.input<typeof FormSchema>;
type Output = z.output<typeof FormSchema>;

/**
 * Turns optional text into what the API stores.
 *
 * @param value - The field's text.
 * @returns The text, or null when it is empty.
 */
function orNull(value: string | null | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

type AddressFormProps = {
  /** The address to change; leave out to add one. */
  address?: Address;
  trigger: ReactNode;
  onSaved?: (address: Address) => void;
};

/**
 * Adds or changes a saved address, in a dialog that fills the screen on phones.
 *
 * @param props - The address, what opens the form, and what to do once saved.
 * @returns The trigger with its form.
 */
export function AddressForm({ address, trigger, onSaved }: AddressFormProps) {
  const [open, setOpen] = useState(false);
  return (
    <Overlay
      side="form"
      title={address ? 'Edit address' : 'Add an address'}
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
    >
      <Fields
        {...(address ? { address } : {})}
        onCancel={() => setOpen(false)}
        onSaved={(saved) => {
          setOpen(false);
          onSaved?.(saved);
        }}
      />
    </Overlay>
  );
}

/**
 * The form inside the dialog. It is created anew each time the dialog opens.
 *
 * @param props - The address to change, if any, and what to do when done.
 * @returns The fields and buttons.
 */
function Fields({
  address,
  onCancel,
  onSaved,
}: {
  address?: Address;
  onCancel: () => void;
  onSaved: (address: Address) => void;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string>();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      label: address?.label ?? '',
      recipientName: address?.recipientName ?? '',
      phone: address?.phone ?? '',
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      city: address?.city ?? '',
      state: address?.state ?? '',
      postalCode: address?.postalCode ?? '',
      country: address?.country ?? 'IN',
      isDefault: address?.isDefault ?? false,
    },
  });
  const country = useWatch({ control, name: 'country' }) ?? 'IN';
  const countries = COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES];

  /**
   * Saves the address.
   *
   * @param values - The checked values.
   * @returns Resolves once it is saved, or once the failure is shown.
   */
  async function save({ isDefault, ...values }: Output): Promise<void> {
    setFailure(undefined);
    const body = {
      ...values,
      label: orNull(values.label),
      line2: orNull(values.line2),
      // The API only accepts "true": a default is replaced, never just switched off.
      ...(isDefault ? { isDefault: true } : {}),
    };
    try {
      const saved = address
        ? await api<Address>('PATCH', `/me/addresses/${address.id}`, body)
        : await api<Address>('POST', '/me/addresses', body);
      await queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
      onSaved(saved);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Try again in a moment.');
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        // The dialog sits inside other forms in React's tree.
        event.stopPropagation();
        void handleSubmit(save)(event);
      }}
      className="flex min-h-full flex-col gap-4"
    >
      {failure && <Notice kind="error">{failure}</Notice>}
      <Field
        label="Label (optional)"
        hint="For example Home or Work."
        error={errors.label && 'Use at most 40 characters.'}
        {...register('label')}
      />
      <Field
        label="Recipient"
        autoComplete="name"
        error={errors.recipientName && 'Enter who receives the parcel.'}
        {...register('recipientName')}
      />
      <Field
        label="Phone"
        type="tel"
        autoComplete="tel"
        error={errors.phone && 'Enter a phone number such as +91 98200 12345.'}
        {...register('phone')}
      />
      <Field
        label="Address line 1"
        autoComplete="address-line1"
        error={errors.line1 && 'Enter the house and street.'}
        {...register('line1')}
      />
      <Field
        label="Address line 2 (optional)"
        autoComplete="address-line2"
        error={errors.line2 && 'Use at most 200 characters.'}
        {...register('line2')}
      />
      <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
        <Field
          label="City"
          autoComplete="address-level2"
          error={errors.city && 'Enter a city.'}
          {...register('city')}
        />
        <Field
          label="Postal code"
          autoComplete="postal-code"
          inputMode={country === 'IN' ? 'numeric' : 'text'}
          error={
            errors.postalCode && (country === 'IN' ? 'Use 6 digits.' : 'Enter a valid postal code.')
          }
          {...register('postalCode')}
        />
        <Field
          label="State"
          autoComplete="address-level1"
          error={errors.state && 'Enter a state.'}
          {...register('state')}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="country" className="text-sm font-semibold">
            Country
          </label>
          <Controller
            control={control}
            name="country"
            render={({ field }) => (
              <Select
                id="country"
                value={field.value ?? 'IN'}
                onChange={field.onChange}
                options={countries.map((code) => ({ value: code, label: countryName(code) }))}
              />
            )}
          />
        </div>
      </div>
      {!address?.isDefault && (
        <Choice type="checkbox" {...register('isDefault')}>
          Make this my default address
        </Choice>
      )}
      <div className="sticky -bottom-5 -mb-5 mt-auto flex gap-2 bg-popover pt-3 pb-5">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" loading={isSubmitting && 'Saving…'}>
          Save address
        </Button>
      </div>
    </form>
  );
}
