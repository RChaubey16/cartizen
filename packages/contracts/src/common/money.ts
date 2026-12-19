import { z } from 'zod';

/** ISO 4217 currency code, e.g. "INR". */
export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'must be a 3-letter uppercase ISO 4217 code');

/** Money as integer minor units (e.g. paise for INR) plus currency. Never a float. */
export const MoneySchema = z.object({
  amount: z.number().int(),
  currency: CurrencyCodeSchema,
});
export type Money = z.infer<typeof MoneySchema>;
