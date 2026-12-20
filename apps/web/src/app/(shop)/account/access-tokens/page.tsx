import type { Metadata } from 'next';
import { TokensView } from '@/components/account/tokens-view';

export const metadata: Metadata = { title: 'Access tokens' };

/**
 * The access tokens with which agents act for the user.
 *
 * @param props - The query; `create` opens the form right away.
 * @returns The page.
 */
export default async function TokensPage({ searchParams }: PageProps<'/account/access-tokens'>) {
  return <TokensView createNow={'create' in (await searchParams)} />;
}
