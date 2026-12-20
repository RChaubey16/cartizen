import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * Shown for unknown addresses.
 *
 * @returns The 404 page.
 */
export default function NotFound() {
  return (
    <div className="page flex flex-col items-start gap-4 py-24">
      <span className="num font-semibold text-muted-foreground">404</span>
      <h1 className="text-h1">We can’t find that page</h1>
      <p className="text-muted-foreground">It may have moved, or the link is wrong.</p>
      <Button asChild>
        <Link href="/">Go to home</Link>
      </Button>
    </div>
  );
}
