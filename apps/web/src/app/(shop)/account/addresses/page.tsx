import type { Metadata } from 'next';
import { AddressesView } from '@/components/account/addresses-view';

export const metadata: Metadata = { title: 'Addresses' };

/**
 * The user's saved addresses.
 *
 * @returns The page.
 */
export default function AddressesPage() {
  return <AddressesView />;
}
