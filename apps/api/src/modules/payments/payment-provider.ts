import type { IncomingHttpHeaders } from 'node:http';

/** Injection token for the configured PaymentProvider. */
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export type ProviderOrderRequest = {
  amountMinor: number;
  currency: string;
  /** Our order number, shown in the provider's dashboard. */
  orderNumber: string;
};

/** What a webhook means to us, independent of the provider. */
export type PaymentWebhookAction =
  | {
      kind: 'captured';
      /** The provider's order id. */
      providerReference: string;
      providerPaymentId: string;
      amountMinor: number;
      currency: string;
    }
  | { kind: 'refunded'; providerPaymentId: string; refundedMinor: number }
  | { kind: 'refund_failed'; providerPaymentId: string }
  | { kind: 'ignored' };

export type PaymentWebhook = {
  /** Unique per event; the same on redelivery. */
  eventId: string;
  type: string;
  action: PaymentWebhookAction;
};

/**
 * A payment company. Implementations make network calls, so never call them inside a
 * database transaction (verifyWebhook is local and may be called anywhere).
 */
export interface PaymentProvider {
  readonly name: 'razorpay';
  /** False when no credentials are set. */
  readonly enabled: boolean;
  /** The key id the browser needs. Not a secret. */
  readonly publicKey: string;

  /** Registers an amount to be paid and returns the provider's order id. */
  createOrder(request: ProviderOrderRequest): Promise<string>;

  /**
   * Refunds a payment in full and returns the refund id. Repeating it with the same
   * idempotency key never refunds twice.
   */
  refund(providerPaymentId: string, idempotencyKey: string): Promise<string>;

  /**
   * Looks for a captured payment of a provider order, for when its webhook never arrived.
   * Returns null when nothing was captured.
   */
  findCapture(
    providerReference: string,
  ): Promise<Extract<PaymentWebhookAction, { kind: 'captured' }> | null>;

  /** Checks the signature over the raw body and reads the event. Throws UNAUTHORIZED. */
  verifyWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): PaymentWebhook;
}
