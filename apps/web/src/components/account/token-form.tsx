'use client';

import {
  AccessTokenScopeSchema,
  CreateAccessTokenRequestSchema,
  type CreatedAccessToken,
} from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { CopyField } from '@/components/ui/copy-field';
import { Field, FieldError } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { SCOPES, connectionCommand } from '@/lib/agent-setup';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { queryKeys } from '@/lib/api/queries';
import { date } from '@/lib/format';

const LIFETIMES = [7, 30, 90, 365];
const DAY_MS = 86_400_000;

type Input = z.input<typeof CreateAccessTokenRequestSchema>;
type Output = z.output<typeof CreateAccessTokenRequestSchema>;

/**
 * Creates an access token.
 *
 * @param props - What to do when it is cancelled or created.
 * @returns The form.
 */
export function TokenForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (token: CreatedAccessToken) => void;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string>();
  const [openedAt] = useState(() => Date.now());
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(CreateAccessTokenRequestSchema),
    defaultValues: { name: '', scopes: ['cart:write', 'checkout:initiate'], expiresInDays: 90 },
  });
  const days = useWatch({ control, name: 'expiresInDays' }) ?? 0;
  const validDays = Number.isInteger(days) && days >= 1 && days <= 365;

  /**
   * Creates the token. Its secret is only in this answer.
   *
   * @param values - The checked values.
   * @returns Resolves once it is created, or once the failure is shown.
   */
  async function create(values: Output): Promise<void> {
    setFailure(undefined);
    try {
      const created = await api<CreatedAccessToken>('POST', '/me/access-tokens', values);
      onCreated(created);
      void queryClient.invalidateQueries({ queryKey: queryKeys.accessTokens });
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === 'RATE_LIMITED'
          ? 'You created many tokens in a short time. Try again in an hour.'
          : error instanceof Error
            ? error.message
            : 'Try again in a moment.',
      );
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(create)(event)}
      className="flex min-h-full flex-col gap-5"
    >
      {failure && <Notice kind="error">{failure}</Notice>}
      <Field
        label="Name"
        placeholder="Claude on my laptop"
        hint="Name it after the agent, so you recognise it in your checkouts."
        error={errors.name && 'Enter a name, up to 100 characters.'}
        {...register('name')}
      />
      <fieldset className="flex flex-col">
        <legend className="pb-1 text-sm font-semibold">Permissions</legend>
        {AccessTokenScopeSchema.options.map((scope) => (
          <Choice
            key={scope}
            type="checkbox"
            value={scope}
            className="items-start border-b py-3 last-of-type:border-0"
            {...register('scopes')}
          >
            <span className="flex flex-col">
              <span className="font-semibold">{SCOPES[scope].title}</span>
              <span className="text-sm text-muted-foreground">{SCOPES[scope].hint}</span>
            </span>
          </Choice>
        ))}
        {errors.scopes && <FieldError>Choose at least one permission.</FieldError>}
      </fieldset>
      <div className="flex flex-col gap-2">
        <Field
          label="Lifetime in days"
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          className="num w-32"
          hint={
            validDays
              ? `1 to 365 days. This token expires on ${date(new Date(openedAt + days * DAY_MS).toISOString())}.`
              : undefined
          }
          error={validDays ? undefined : 'Choose 1 to 365 days.'}
          {...register('expiresInDays', { valueAsNumber: true })}
        />
        <div className="flex flex-wrap gap-2">
          {LIFETIMES.map((lifetime) => (
            <button
              key={lifetime}
              type="button"
              aria-pressed={days === lifetime}
              onClick={() => setValue('expiresInDays', lifetime)}
              className="num min-h-11 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:min-h-9"
            >
              {lifetime} days
            </button>
          ))}
        </div>
      </div>
      <Notice kind="info">
        Whatever you choose, an agent can never place an order or see your addresses.
      </Notice>
      <div className="sticky -bottom-5 mt-auto -mb-5 flex justify-end gap-2 bg-popover pt-3 pb-5">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1 md:flex-none" loading={isSubmitting && 'Creating…'}>
          Create token
        </Button>
      </div>
    </form>
  );
}

/**
 * Shows a new token, once, with the command that uses it.
 *
 * @param props - The token, and what to do when the user has copied it.
 * @returns The panel.
 */
export function NewToken({ token, onDone }: { token: CreatedAccessToken; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-5 pt-6">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-5" strokeWidth={2.5} aria-hidden />
      </span>
      <h2 className="text-h3 leading-tight break-words tracking-[-0.02em]">
        “{token.name}” is ready
      </h2>
      <Notice kind="warning">
        <strong className="font-semibold">Copy the token now. You won’t see it again.</strong> Put
        it straight into your agent, not in a note or a chat.
      </Notice>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Your token</span>
        <CopyField value={token.token} action="Copy token" wrap />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Connection command, with your token</span>
        <CopyField value={connectionCommand(token.token)} action="Copy connection command" wrap />
      </div>
      <p className="text-sm text-muted-foreground">
        {token.scopes.map((scope) => SCOPES[scope].short).join(' · ')} · expires{' '}
        {date(token.expiresAt)}
      </p>
      <Button className="md:self-end" onClick={onDone}>
        I’ve copied it
      </Button>
    </div>
  );
}
