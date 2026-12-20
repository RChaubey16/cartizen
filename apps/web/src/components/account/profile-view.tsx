'use client';

import {
  ChangePasswordRequestSchema,
  type CurrentUser,
  PASSWORD_MIN_LENGTH,
  PersonNameSchema,
} from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { queryKeys, useUser } from '@/lib/api/queries';
import { AccountHeading } from './account-heading';

const FORM = 'flex max-w-[560px] flex-col items-start gap-4 border-t pt-6 lg:max-w-none lg:pt-8';
const FIELD = 'w-full max-w-[420px]';
const NameSchema = z.object({ name: PersonNameSchema });

/**
 * Says that a form was saved.
 *
 * @param props - The message; nothing is shown without one.
 * @returns The message, announced to screen readers.
 */
function Saved({ children }: { children: string | false }) {
  return (
    <span role="status" className="flex items-center gap-2 text-sm font-semibold text-success">
      {children && (
        <>
          <Check className="size-4" aria-hidden />
          {children}
        </>
      )}
    </span>
  );
}

/**
 * Changes the user's name. The email is shown but can't be changed.
 *
 * @param props - The user.
 * @returns The form.
 */
function DetailsForm({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(NameSchema), defaultValues: { name: user.name } });

  /**
   * Saves the name.
   *
   * @param values - The checked values.
   * @returns Resolves once saved, or once the failure is shown.
   */
  async function save(values: { name: string }): Promise<void> {
    setSaved(false);
    try {
      const updated = await api<CurrentUser>('PATCH', '/me', values);
      queryClient.setQueryData(queryKeys.user, updated);
      reset({ name: updated.name });
      setSaved(true);
    } catch (error) {
      toastError('Couldn’t save your details', error);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(save)(event)} className={FORM}>
      <h2 className="text-xl tracking-[-0.02em]">Your details</h2>
      <Field
        label="Name"
        autoComplete="name"
        wrapperClassName={FIELD}
        error={errors.name && 'Enter your name, up to 100 characters.'}
        {...register('name')}
      />
      <Field
        label="Email"
        value={user.email}
        readOnly
        hint="Your email can’t be changed."
        wrapperClassName={FIELD}
      />
      <div className="flex items-center gap-4">
        <Button type="submit" loading={isSubmitting && 'Saving…'}>
          Save
        </Button>
        <Saved>{saved && !isDirty && 'Saved'}</Saved>
      </div>
    </form>
  );
}

/**
 * Changes the user's password.
 *
 * @returns The form.
 */
function PasswordForm() {
  const [changed, setChanged] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(ChangePasswordRequestSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  /**
   * Changes the password, which signs out the user's other devices.
   *
   * @param values - Both passwords.
   * @returns Resolves once changed, or once the failure is shown.
   */
  async function change(values: { currentPassword: string; newPassword: string }): Promise<void> {
    setChanged(false);
    try {
      await api('POST', '/me/password', values);
      reset();
      setChanged(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        const message = `${error.message}.`;
        setError('currentPassword', { type: 'wrong', message }, { shouldFocus: true });
        return;
      }
      toastError('Couldn’t change your password', error);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(change)(event)} className={FORM}>
      <h2 className="text-xl tracking-[-0.02em]">Password</h2>
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        wrapperClassName={FIELD}
        error={
          errors.currentPassword &&
          (errors.currentPassword.type === 'wrong'
            ? errors.currentPassword.message
            : 'Enter your current password.')
        }
        {...register('currentPassword')}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        wrapperClassName={FIELD}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={errors.newPassword && `Use at least ${PASSWORD_MIN_LENGTH} characters.`}
        {...register('newPassword')}
      />
      <div className="max-w-[560px]">
        <Notice kind="info">
          Changing your password doesn’t disconnect AI agents. To stop an agent, revoke its token in{' '}
          <Link
            href="/account/access-tokens"
            className="font-semibold underline underline-offset-4"
          >
            Access tokens
          </Link>
          .
        </Notice>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="outline" loading={isSubmitting && 'Changing…'}>
          Change password
        </Button>
        <Saved>{changed && 'Password changed. Your other devices are signed out.'}</Saved>
      </div>
    </form>
  );
}

/**
 * The profile page's content.
 *
 * @returns Both forms.
 */
export function ProfileView() {
  const { data: user, error, refetch } = useUser();
  return (
    <>
      <AccountHeading title="Profile" />
      {user ? (
        <>
          <DetailsForm user={user} />
          <PasswordForm />
        </>
      ) : (
        <LoadState what="Your profile" error={error} onRetry={refetch} />
      )}
    </>
  );
}
