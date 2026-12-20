import type { Metadata } from 'next';
import { AgentCheckoutsView } from '@/components/account/agent-checkouts-view';

export const metadata: Metadata = { title: 'Agent checkouts' };

/**
 * The user's checkouts that agents prepared.
 *
 * @returns The page.
 */
export default function AgentCheckoutsPage() {
  return <AgentCheckoutsView />;
}
