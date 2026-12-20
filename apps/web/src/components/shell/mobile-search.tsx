'use client';

import type { CategoryNode } from '@cartizen/contracts';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Overlay, OverlayClose } from '@/components/ui/overlay';
import { CategoryLinks } from './category-links';

/**
 * The full-screen search for phones and tablets.
 *
 * @param props - The category tree, offered as a way to browse instead.
 * @returns The search button with its overlay, hidden from 1024 px.
 */
export function MobileSearch({ categories }: { categories: CategoryNode[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  /**
   * Opens the results page for the typed words.
   *
   * @param event - The form submission.
   * @returns Nothing; does nothing for an empty field.
   */
  function search(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    if (!q) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <Overlay
      side="full"
      title="Search"
      hideHeader
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="ghost" size="icon" aria-label="Search" className="lg:hidden">
          <Search className="size-5" aria-hidden />
        </Button>
      }
    >
      <form role="search" onSubmit={search} className="flex items-center gap-2 py-3">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-4 size-[18px] -translate-y-1/2" aria-hidden />
          <input
            type="search"
            name="q"
            enterKeyHint="search"
            maxLength={100}
            aria-label="Search products"
            placeholder="Search products"
            className="h-12 w-full rounded-full bg-secondary pr-4 pl-11 placeholder:text-muted-foreground"
          />
        </div>
        <OverlayClose className="h-11 px-2 font-medium">Cancel</OverlayClose>
      </form>
      <p className="py-3 text-sm text-muted-foreground">
        Press search on your keyboard to see results. Search looks at product names and
        descriptions.
      </p>
      <p className="pt-6 pb-2 text-sm font-semibold">Or browse a category</p>
      <CategoryLinks categories={categories} />
    </Overlay>
  );
}
