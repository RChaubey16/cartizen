export class TimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Operation timed out after ${timeoutMs}ms`);
    this.name = 'TimeoutError';
  }
}

/**
 * Waits for a promise, but rejects with a TimeoutError if it does not settle within
 * `timeoutMs`. The timer is always cleared. The original operation is not cancelled.
 *
 * @param promise - The operation to wait for.
 * @param timeoutMs - How long to wait, in milliseconds.
 * @returns The promise's value when it settles in time.
 */
export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(timeoutMs)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
