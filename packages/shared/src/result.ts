/** A typed success-or-failure value for domain operations that fail expectedly. */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

/**
 * Wraps a successful outcome.
 *
 * @param value - The result of the operation.
 * @returns A Result in the success state.
 */
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
/**
 * Wraps an expected failure.
 *
 * @param error - What went wrong.
 * @returns A Result in the failure state.
 */
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
