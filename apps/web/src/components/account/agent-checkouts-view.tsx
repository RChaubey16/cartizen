'use client';

import type { AgentCheckout } from '@cartizen/contracts';
import { Bot } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/load-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAgentCheckouts } from '@/lib/api/queries';
import { cn } from '@/lib/cn';
import { dateTime, price } from '@/lib/format';
import { AccountHeading } from './account-heading';

/**
 * Leads to what matters about a checkout: confirming it, its order, or what it held.
 *
 * @param props - The checkout.
 * @returns The link.
 */
function Action({ checkout }: { checkout: AgentCheckout }) {
  if (checkout.status === 'PENDING') {
    return (
      <Button asChild size="sm" className="w-full lg:w-auto">
        <Link href={`/agent-checkouts/${checkout.id}`}>Review and confirm</Link>
      </Button>
    );
  }
  return (
    <Link
      href={
        checkout.orderId ? `/account/orders/${checkout.orderId}` : `/agent-checkouts/${checkout.id}`
      }
      className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 lg:min-h-0"
    >
      {checkout.orderId ? 'View order' : 'View'}
    </Link>
  );
}

/**
 * The checkouts that agents prepared, newest first.
 *
 * @returns The page's content.
 */
export function AgentCheckoutsView() {
  const { data, error, refetch } = useAgentCheckouts();
  return (
    <>
      <AccountHeading title="Agent checkouts">
        The last 20 checkouts your agents prepared. Each one waits for you for an hour.
      </AccountHeading>
      {!data ? (
        <LoadState what="Your agent checkouts" error={error} onRetry={refetch} rows="h-20" />
      ) : data.items.length > 0 ? (
        <ul className="num flex flex-col gap-3 lg:gap-0 lg:border-t lg:border-foreground">
          {data.items.map((checkout) => (
            <li
              key={checkout.id}
              className={cn(
                'grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-md border p-4 lg:min-h-16 lg:grid-cols-[2fr_1.5fr_1fr_1.2fr_11rem] lg:rounded-none lg:border-0 lg:border-b lg:px-0 lg:py-2',
                checkout.status === 'PENDING' && 'border-foreground lg:border-border',
              )}
            >
              <span className="min-w-0 font-semibold break-words">{checkout.agent.name}</span>
              <span className="lg:order-1">
                <StatusBadge agentCheckout={checkout.status} />
              </span>
              <span className="text-sm text-muted-foreground lg:text-[15px] lg:text-foreground">
                {dateTime(checkout.createdAt)}
              </span>
              <span className="text-right font-semibold lg:pr-6">{price(checkout.total)}</span>
              <span className="col-span-2 pt-1 lg:order-2 lg:col-span-1 lg:pt-0 lg:text-right">
                <Action checkout={checkout} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Bot}
          title="No agent checkouts"
          action={
            <Button asChild>
              <Link href="/agents">Connect an AI agent</Link>
            </Button>
          }
        >
          When an agent prepares a checkout, you review it here.
        </EmptyState>
      )}
    </>
  );
}
