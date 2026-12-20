'use client';

import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useAgentCheckouts } from '@/lib/api/queries';

/**
 * Points to an agent's checkout while it waits for the user.
 *
 * @returns The notice bar, or nothing when no checkout is waiting.
 */
export function AgentNotice() {
  const { data } = useAgentCheckouts();
  const waiting = data?.items.find((checkout) => checkout.status === 'PENDING');
  if (!waiting) return null;
  return (
    <div className="bg-secondary text-sm">
      <div className="page flex min-h-10 items-center gap-3 py-2 lg:justify-center">
        <Clock className="size-4 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold">{waiting.agent.name}</strong> prepared a checkout for
          you to confirm.
        </span>
        <Link
          href={`/agent-checkouts/${waiting.id}`}
          className="shrink-0 py-1 font-semibold underline underline-offset-4"
        >
          Review<span className="sr-only md:not-sr-only"> checkout</span>
        </Link>
      </div>
    </div>
  );
}
