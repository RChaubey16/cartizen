'use client';

import {
  type AccessToken,
  type CreatedAccessToken,
  MAX_ACTIVE_ACCESS_TOKENS,
} from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { Overlay } from '@/components/ui/overlay';
import { StatusBadge } from '@/components/ui/status-badge';
import { toastError } from '@/components/ui/toast';
import { SCOPES } from '@/lib/agent-setup';
import { api } from '@/lib/api/client';
import { queryKeys, useAccessTokens } from '@/lib/api/queries';
import { cn } from '@/lib/cn';
import { date, recent } from '@/lib/format';
import { AccountHeading } from './account-heading';
import { NewToken, TokenForm } from './token-form';

/**
 * Says when a token stops or stopped working.
 *
 * @param token - The token.
 * @returns E.g. "18 Feb 2027" or "Expired 1 Oct 2026".
 */
function expiry(token: AccessToken): string {
  return `${token.status === 'EXPIRED' ? 'Expired ' : ''}${date(token.expiresAt)}`;
}

/**
 * The permissions of a token as small labels.
 *
 * @param props - The token.
 * @returns The labels.
 */
function Scopes({ token }: { token: AccessToken }) {
  return (
    <ul className="flex flex-wrap gap-1">
      {token.scopes.map((scope) => (
        <li key={scope} className="rounded-sm bg-secondary px-2 py-0.5 text-[13px] font-medium">
          {SCOPES[scope].short}
        </li>
      ))}
    </ul>
  );
}

/**
 * Stops a token from working, after asking.
 *
 * @param props - The token, and the button's classes.
 * @returns The button with its dialog.
 */
function Revoke({ token, className }: { token: AccessToken; className?: string }) {
  const queryClient = useQueryClient();
  const revoke = useMutation({
    mutationFn: () => api('DELETE', `/me/access-tokens/${token.id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.accessTokens }),
    onError: (error) => toastError('Couldn’t revoke the token', error),
  });
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="destructive"
          size="sm"
          className={className}
          aria-label={`Revoke ${token.name}`}
        >
          Revoke
        </Button>
      }
      title={`Revoke “${token.name}”?`}
      description="The agent that uses it stops working at once. This can’t be undone."
      cancelLabel="Keep token"
      confirmLabel="Revoke token"
      busyLabel="Revoking…"
      onConfirm={() => revoke.mutateAsync()}
    />
  );
}

/**
 * The tokens: a table from 1280 px, cards below it.
 *
 * @param props - The tokens.
 * @returns The list.
 */
function TokenList({ tokens }: { tokens: AccessToken[] }) {
  return (
    <>
      <table className="num hidden w-full text-left text-[15px] min-[1280px]:table">
        <thead className="border-b border-foreground text-[13px]">
          <tr className="[&_th]:py-3 [&_th]:pr-4 [&_th]:font-semibold [&_th]:text-muted-foreground">
            <th>Name</th>
            <th>Token</th>
            <th>Permissions</th>
            <th>Status</th>
            <th>Created</th>
            <th>Last used</th>
            <th>Expires</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => (
            <tr key={token.id} className="border-b [&_td]:py-3.5 [&_td]:pr-4">
              <td
                className={cn(
                  'max-w-52 font-semibold break-words',
                  token.status !== 'ACTIVE' && 'text-muted-foreground',
                )}
              >
                {token.name}
              </td>
              <td className="tok text-muted-foreground">{token.prefix}…</td>
              <td className="max-w-44">
                <Scopes token={token} />
              </td>
              <td>
                <StatusBadge token={token.status} />
              </td>
              <td>{date(token.createdAt)}</td>
              <td>{token.lastUsedAt ? recent(token.lastUsedAt) : 'Never'}</td>
              <td>{expiry(token)}</td>
              <td className="!pr-0 text-right">
                {token.status === 'ACTIVE' ? <Revoke token={token} /> : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid gap-4 md:grid-cols-2 min-[1280px]:hidden">
        {tokens.map((token) => (
          <li key={token.id} className="flex flex-col gap-2 rounded-md border p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 text-base font-semibold tracking-normal break-words">
                {token.name}
              </h2>
              <StatusBadge token={token.status} />
            </div>
            <span className="tok text-[15px] text-muted-foreground">{token.prefix}…</span>
            <Scopes token={token} />
            <dl className="num grid grid-cols-[5.5rem_1fr] gap-y-0.5 text-sm [&_dt]:text-muted-foreground">
              <dt>Created</dt>
              <dd>{date(token.createdAt)}</dd>
              <dt>Last used</dt>
              <dd>{token.lastUsedAt ? recent(token.lastUsedAt) : 'Never'}</dd>
              <dt>Expires</dt>
              <dd>{date(token.expiresAt)}</dd>
            </dl>
            {token.status === 'ACTIVE' && <Revoke token={token} className="mt-auto w-full" />}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The access tokens page's content.
 *
 * @param props - Whether to open the form right away.
 * @returns The tokens and the form to create one.
 */
export function TokensView({ createNow }: { createNow: boolean }) {
  const { data: tokens, error, refetch } = useAccessTokens();
  const [open, setOpen] = useState(createNow);
  const [created, setCreated] = useState<CreatedAccessToken>();
  const active = tokens?.filter((token) => token.status === 'ACTIVE').length ?? 0;

  const create = (
    <Button disabled={active >= MAX_ACTIVE_ACCESS_TOKENS} onClick={() => setOpen(true)}>
      <Plus className="size-4" aria-hidden />
      Create token
    </Button>
  );
  const some = tokens && tokens.length > 0;
  return (
    <>
      <AccountHeading title="Access tokens" action={some && create}>
        {tokens && `${active} active of ${MAX_ACTIVE_ACCESS_TOKENS}. `}Tokens let an AI agent act
        for you.
      </AccountHeading>
      <Notice kind="info">
        <strong className="font-semibold">
          An agent can never place an order or see your addresses
        </strong>
        , whatever a token allows. It can only prepare a checkout for you to confirm.
      </Notice>
      {!tokens ? (
        <LoadState what="Your tokens" error={error} onRetry={refetch} rows="h-16" />
      ) : some ? (
        <TokenList tokens={tokens} />
      ) : (
        <EmptyState icon={KeyRound} title="No access tokens" action={create}>
          Create one to let an agent such as Claude fill your cart.
        </EmptyState>
      )}
      <p className="text-sm text-muted-foreground">
        {some && 'Expired and revoked tokens stay here for your records. '}
        <Link href="/agents" className="inline-block py-2 underline underline-offset-4">
          How agents work
        </Link>
      </p>
      <Overlay
        side="form"
        title={created ? 'Your new access token' : 'Create an access token'}
        hideHeader={Boolean(created)}
        persistent={Boolean(created)}
        open={open}
        onOpenChange={setOpen}
      >
        {created ? (
          <NewToken
            token={created}
            onDone={() => {
              setOpen(false);
              setCreated(undefined);
            }}
          />
        ) : (
          <TokenForm onCancel={() => setOpen(false)} onCreated={setCreated} />
        )}
      </Overlay>
    </>
  );
}
