import { notFound } from 'next/navigation';

/**
 * Catches unknown addresses, so the 404 page keeps the shop's header and footer.
 *
 * @returns Never; it always shows the 404 page.
 */
export default function MissingPage(): never {
  notFound();
}
