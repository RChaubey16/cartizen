'use client';

import {
  LoginRequestSchema,
  PASSWORD_MIN_LENGTH,
  RegisterRequestSchema,
  type SessionResponse,
} from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, rememberSession } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { queryKeys } from '@/lib/api/queries';
import { count } from '@/lib/format';
import { signInHref, signInReason } from '@/lib/return-path';

/** Both modes share one form; signing in just ignores the name. */
const SignInSchema = LoginRequestSchema.extend({ name: z.string() });
type Values = { name: string; email: string; password: string };

type AuthFormProps = {
  mode: 'sign-in' | 'register';
  /** Where to go afterwards; already checked to be on this site. */
  next: string;
};

/**
 * Signs in or creates an account, then continues where the visitor was going.
 *
 * @param props - Which of the two, and the page to continue to.
 * @returns The form.
 */
export function AuthForm({ mode, next }: AuthFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string>();
  const registering = mode === 'register';
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<Values>({
    defaultValues: { name: '', email: '', password: '' },
    resolver: zodResolver(registering ? RegisterRequestSchema : SignInSchema),
  });
  const reason = signInReason(next);
  const problems = Object.keys(errors).filter((name) => name !== 'root').length;

  /**
   * Sends the form. The answer holds the new session; an anonymous cart has been merged.
   *
   * @param values - The checked values.
   * @returns Resolves once signed in, or once the failure is shown.
   */
  async function submit({ name, ...credentials }: Values): Promise<void> {
    setFailure(undefined);
    try {
      const session = await api<SessionResponse>(
        'POST',
        registering ? '/auth/register' : '/auth/login',
        registering ? { name, ...credentials } : credentials,
      );
      // Nothing of the previous visitor may stay behind.
      queryClient.clear();
      rememberSession(session);
      queryClient.setQueryData(queryKeys.user, session.user);
      router.replace(next);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'CONFLICT') {
        setError('email', { type: 'taken' }, { shouldFocus: true });
        return;
      }
      // Marks the form as not sent, so it can be used again.
      setError('root', { type: 'failed' });
      setFailure(
        code === 'UNAUTHORIZED'
          ? 'That email and password don’t match. Check them and try again.'
          : code === 'RATE_LIMITED'
            ? 'Too many attempts. Wait a few minutes, then try again.'
            : error instanceof Error
              ? error.message
              : 'Try again in a moment.',
      );
    }
  }

  const emailError =
    errors.email &&
    (errors.email.type === 'taken'
      ? 'An account with this email already exists. Sign in instead.'
      : 'Enter an email address such as name@example.com.');
  const passwordError =
    errors.password &&
    (registering
      ? `Use at least ${PASSWORD_MIN_LENGTH} characters. You have ${getValues('password').length}.`
      : 'Enter your password.');

  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6 px-5 pt-6 md:px-0 lg:pt-20">
      {reason && !failure && problems === 0 && <Notice kind="info">{reason}</Notice>}
      <h1 className="text-h1 lg:text-5xl">{registering ? 'Create an account' : 'Sign in'}</h1>
      {failure && <Notice kind="error">{failure}</Notice>}
      {problems > 1 && (
        <Notice kind="error">Fix the {count(problems, 'field')} below to continue.</Notice>
      )}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="flex flex-col gap-5"
      >
        {registering && (
          <Field
            label="Name"
            autoComplete="name"
            error={errors.name && 'Enter your name.'}
            {...register('name')}
          />
        )}
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={emailError}
          {...register('email')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete={registering ? 'new-password' : 'current-password'}
          error={passwordError}
          {...(registering ? { hint: `At least ${PASSWORD_MIN_LENGTH} characters` } : {})}
          {...register('password')}
        />
        <Button
          type="submit"
          size="lg"
          className="mt-1"
          loading={
            (isSubmitting || isSubmitSuccessful) &&
            (registering ? 'Creating account…' : 'Signing in…')
          }
        >
          {registering ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <p>
        {registering ? 'Already have an account? ' : 'New to Cartizen? '}
        <Link
          href={signInHref(next, registering ? '/sign-in' : '/register')}
          className="inline-block py-2 font-semibold underline underline-offset-4"
        >
          {registering ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </div>
  );
}
