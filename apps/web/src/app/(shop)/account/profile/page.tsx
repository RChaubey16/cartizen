import type { Metadata } from 'next';
import { ProfileView } from '@/components/account/profile-view';

export const metadata: Metadata = { title: 'Profile' };

/**
 * The user's name, email and password.
 *
 * @returns The page.
 */
export default function ProfilePage() {
  return <ProfileView />;
}
