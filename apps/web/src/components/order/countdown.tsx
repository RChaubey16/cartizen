'use client';

import { useEffect, useState } from 'react';

/** Minutes at which screen readers are told how much time is left. */
const ANNOUNCE_AT = [10, 5, 1];

/**
 * Counts down to a moment.
 *
 * @param until - The moment, as an ISO timestamp; null when there is nothing to wait for.
 * @returns The seconds left, 0 once it has passed, or null without a moment.
 */
export function useSecondsLeft(until: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)) : null;
}

/**
 * Shows the time left as minutes and seconds. Screen readers hear it at 10, 5 and 1
 * minutes instead of every second.
 *
 * @param props - The seconds left.
 * @returns The time, e.g. "28:41".
 */
export function Countdown({ seconds }: { seconds: number }) {
  const minutes = Math.floor(seconds / 60);
  const announced = ANNOUNCE_AT.findLast((mark) => seconds <= mark * 60);
  return (
    <>
      <span className="num" aria-hidden>
        {String(minutes).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
      </span>
      <span role="status" className="sr-only">
        {announced && seconds > 0 && `${announced} ${announced === 1 ? 'minute' : 'minutes'}`}
      </span>
    </>
  );
}
