import { redirect } from 'next/navigation';

/**
 * Leads to the first account page.
 *
 * @returns Never; it redirects.
 */
export default function AccountPage(): never {
  redirect('/account/profile');
}
