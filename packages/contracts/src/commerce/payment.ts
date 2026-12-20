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

/** Where an order's online payment stands. */
export const PaymentStatusSchema = z.enum([
  /** Started; no money received yet. */
  'CREATED',
  'CAPTURED',
  /** Received after the order was cancelled or expired; being refunded in full. */
  'REFUND_PENDING',
  'REFUNDED',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

const orderPaymentFields = {
  status: PaymentStatusSchema,
  amount: MoneySchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};

/** `payment` is null until the customer starts paying. */
export const OrderPaymentResponseSchema = z
  .object({ payment: z.object(orderPaymentFields).nullable() })
  .meta({ id: 'OrderPaymentResponse' });
export type OrderPaymentResponse = z.infer<typeof OrderPaymentResponseSchema>;

/** Adds the provider's ids, for looking the payment up in its dashboard. */
export const AdminOrderPaymentResponseSchema = z
  .object({
    payment: z
      .object({
        ...orderPaymentFields,
        provider: z.string(),
        providerOrderId: z.string(),
        providerPaymentId: z.string().nullable(),
        providerRefundId: z.string().nullable(),
      })
      .nullable(),
  })
  .meta({ id: 'AdminOrderPaymentResponse' });
export type AdminOrderPaymentResponse = z.infer<typeof AdminOrderPaymentResponseSchema>;
