import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';

export type HistoryEntry = {
  title: string;
  at: string;
  /** Who or what did it, or why. */
  detail?: string | null | undefined;
  note?: string | null | undefined;
};

/**
 * What happened to an order, oldest first. The last entry is where it stands now.
 *
 * @param props - The entries.
 * @returns The list.
 */
export function StatusHistory({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => {
        const last = index === entries.length - 1;
        return (
          <li key={`${entry.title}-${entry.at}`} className="relative flex gap-4 pb-5 last:pb-0">
            {!last && (
              <span aria-hidden className="absolute top-5 bottom-0 left-[5px] w-px bg-border" />
            )}
            <span
              aria-hidden
              className={cn(
                'mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-foreground',
                last && 'bg-foreground',
              )}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[15px] font-semibold">{entry.title}</span>
              <span className="num text-sm break-words text-muted-foreground">
                {dateTime(entry.at)}
                {entry.detail && ` · ${entry.detail}`}
              </span>
              {entry.note && (
                <span className="text-sm break-words text-muted-foreground">{entry.note}</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
