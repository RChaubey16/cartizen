import { z } from 'zod';
import { MoneySchema } from '../common/money.js';

/**
 * What the browser needs to open the provider's payment window for an order. Success in
 * that window proves nothing: the order becomes PAID only through the provider's webhook,
 * so clients should poll the order afterwards.
 */
export const PaymentSessionSchema = z
  .object({
    paymentId: z.uuid(),
    provider: z.literal('razorpay'),
    /** The provider's public key id. Not a secret. */
    keyId: z.string(),
    /** Razorpay's `order_id`. */
    providerOrderId: z.string(),
    amount: MoneySchema,
    /** When the order lapses if it is still unpaid. */
    expiresAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'PaymentSession' });
export type PaymentSession = z.infer<typeof PaymentSessionSchema>;
