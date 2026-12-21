import { Check, X } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Abilities, AGENT_CAN, AGENT_NEVER } from '@/components/agent/abilities';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { connectionCommand } from '@/lib/agent-setup';

export const metadata: Metadata = {
  title: 'Connect an AI agent',
  description:
    'Let an AI agent such as Claude find products and fill your cart. You confirm every order.',
};

const STEPS = [
  {
    title: 'Create a token',
    text: 'Name it after the agent, choose what it may do and how long it lasts, from 1 to 365 days.',
  },
  {
    title: 'Add it to your agent',
    text: 'Paste the connection command into your agent. The token is shown once, so copy it then.',
  },
  {
    title: 'Confirm what it prepares',
    text: 'The agent gives you a link. Check the items and the total, choose an address, confirm, and pay.',
  },
];

/**
 * Explains how to connect an AI agent.
 *
 * @returns The page.
 */
export default async function AgentsPage() {
  // The address in the command is read when the page is requested, not when it is built.
  await connection();
  return (
    <>
      <section className="dark bg-[#111] text-foreground">
        <div className="page grid gap-10 py-12 lg:grid-cols-12 lg:items-end lg:py-24">
          <div className="flex flex-col items-start gap-5 lg:col-span-7 lg:gap-6">
            <p className="text-sm font-medium text-muted-foreground">Connect an AI agent</p>
            <h1 className="text-h1 md:text-6xl xl:text-[80px] xl:leading-none">
              Let an agent shop. You confirm every order.
            </h1>
            <p className="max-w-[640px] leading-normal text-muted-foreground lg:text-lg">
              An agent such as Claude can find products, fill your cart and prepare a checkout. You
              review it on Cartizen, choose the address and confirm. Then you pay.
            </p>
            <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row">
              <Button asChild>
                <Link href="/account/access-tokens?create">Create an access token</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/account/access-tokens">Manage your tokens</Link>
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-8 lg:col-span-4 lg:col-start-9">
            <Abilities title="An agent can, if you allow it" items={AGENT_CAN} icon={Check} />
            <Abilities
              title="An agent can never"
              items={[...AGENT_NEVER, 'Change your password or account']}
              icon={X}
            />
          </div>
        </div>
      </section>
      <section className="page flex flex-col gap-6 pt-12 lg:gap-8 lg:pt-24">
        <h2 className="text-h2 xl:text-[40px]">Three steps</h2>
        <ol className="grid gap-10 lg:grid-cols-3 lg:gap-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col gap-3 lg:rounded-md lg:bg-secondary lg:p-8"
            >
              <span
                aria-hidden
                className="num text-[40px] leading-none font-extrabold tracking-[-0.04em] lg:text-[56px]"
              >
                0{index + 1}
              </span>
              <h3 className="text-xl leading-tight font-bold tracking-[-0.02em] lg:text-2xl">
                {step.title}
              </h3>
              <p className="leading-normal text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="page grid gap-5 pt-12 lg:grid-cols-12 lg:gap-3 lg:pt-24">
        <div className="flex flex-col gap-2 lg:col-span-4">
          <h2 className="text-h3 lg:text-[32px]">The connection command</h2>
          <p className="leading-normal text-muted-foreground">
            This one is for Claude Code. Replace the token at the end with yours. Without a token an
            agent can still browse products and categories.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-7 lg:col-start-6">
          <CopyField value={connectionCommand()} action="Copy connection command" wrap />
          <p className="text-sm text-muted-foreground">
            Revoke a token at any time in Access tokens. The agent stops working at once.
          </p>
        </div>
      </section>
    </>
  );
}
