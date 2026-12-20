import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth/auth-form';
import { safeReturnPath } from '@/lib/return-path';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };

/**
 * The page at /register. `?next=` is where the visitor continues afterwards.
 *
 * @param props - The query parameters.
 * @returns The page.
 */
export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  const { next } = await searchParams;
  return <AuthForm mode="register" next={safeReturnPath(typeof next === 'string' ? next : null)} />;
}
