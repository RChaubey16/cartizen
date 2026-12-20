import type { Metadata } from 'next';
import { AgentCheckoutView } from '@/components/agent/agent-checkout-view';
import { SignedInAs } from '@/components/agent/signed-in-as';
import { CheckoutFrame } from '@/components/shell/checkout-frame';

export const metadata: Metadata = { title: 'Review agent checkout', robots: { index: false } };

/**
 * Where the link leads that an agent gives to its user.
 *
 * @param props - The route parameters.
 * @returns The page.
 */
export default async function AgentCheckoutPage({ params }: PageProps<'/agent-checkouts/[id]'>) {
  return (
    <CheckoutFrame aside={<SignedInAs />}>
      <div className="page max-w-[1344px] pt-6 lg:pt-12">
        <AgentCheckoutView checkoutId={(await params).id} />
      </div>
    </CheckoutFrame>
  );
}
