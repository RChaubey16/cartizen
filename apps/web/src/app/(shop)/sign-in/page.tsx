import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth/auth-form';
import { safeReturnPath } from '@/lib/return-path';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

/**
 * The page at /sign-in. `?next=` is where the visitor continues afterwards.
 *
 * @param props - The query parameters.
 * @returns The page.
 */
export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const { next } = await searchParams;
  return <AuthForm mode="sign-in" next={safeReturnPath(typeof next === 'string' ? next : null)} />;
}
