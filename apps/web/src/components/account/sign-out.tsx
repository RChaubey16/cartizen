'use client';

import { useState } from 'react';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';

/**
 * Signs out and goes to the home page with a full page load, so nothing of the account
 * stays in memory.
 *
 * @param props - The button's classes.
 * @returns The button.
 */
export function SignOut({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);

  /**
   * Ends the session.
   *
   * @returns Resolves once the browser is leaving, or the failure is shown.
   */
  async function signOut(): Promise<void> {
    setBusy(true);
    try {
      await api('POST', '/auth/logout');
      window.location.assign('/');
    } catch (error) {
      setBusy(false);
      toastError('Couldn’t sign you out', error);
    }
  }

  return (
    <button type="button" disabled={busy} onClick={() => void signOut()} className={className}>
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
