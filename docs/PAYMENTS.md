# Payments

Orders are paid online through [Razorpay](https://razorpay.com/docs/) in **test mode**. Live keys
(`rzp_live_…`) are refused at startup on purpose. Without credentials the API runs normally and
starting a payment answers 503.

## Flow

1. `POST /api/v1/checkout` creates the order as `PENDING_PAYMENT` and reserves its stock.
2. `POST /api/v1/orders/:orderId/payment` registers the amount with Razorpay, outside any database
   transaction, and returns `keyId` and `providerOrderId`. Repeating it returns the same payment.
3. The browser opens Razorpay Checkout with those values. Whatever it reports is **not** proof of
   payment.
4. Razorpay calls `POST /api/v1/webhooks/razorpay`. Once the signature is verified, the order
   becomes `PAID`. The browser polls `GET /api/v1/orders/:orderId` to find out.

| Webhook event                             | Effect                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| `payment.captured`                        | Order becomes `PAID`                                           |
| `payment.captured` on a dead order        | Order stays `CANCELLED`/`EXPIRED`; payment refunded by the job |
| `refund.processed`, full amount           | Order becomes `REFUNDED`; stock is not changed                 |
| `refund.processed`, partial               | Recorded only                                                  |
| `refund.failed`, wrong amount, paid twice | Logged as an error: "Payment needs manual attention"           |
| anything else, including `payment.failed` | Recorded and ignored; the customer can try again               |

If a webhook never arrives, the API finds the payment itself: it asks Razorpay about payments that
were started but not confirmed after 5, 10, 20, 40 minutes and so on, for three days, and applies a
capture exactly like its webhook (stored as a `reconciliation` event). The problems marked "needs
manual attention" are also posted to `ALERT_WEBHOOK_URL` when it is set; see the
[runbook](RUNBOOK.md#a-payment-needs-manual-attention).

Each event is stored once in `payment_events` (type and outcome only, never the payload, which holds
personal data). Refunds of paid orders are made in the Razorpay dashboard.

## Setup

1. In the Razorpay dashboard, switch to **Test Mode** and create an API key.
2. Make sure **automatic capture** is on in the payment capture settings. Payments that are only
   authorized never mark an order paid.
3. Add a webhook to `https://<public host>/api/v1/webhooks/razorpay` with a long random secret and
   the events `payment.captured`, `payment.failed`, `refund.processed` and `refund.failed`. For
   local development, expose port 4000 with a tunnel.
4. Put the values in `.env` (never commit them) and restart:

```bash
RAZORPAY_KEY_ID=rzp_test_…
RAZORPAY_KEY_SECRET=…
RAZORPAY_WEBHOOK_SECRET=…   # the secret from step 3, at least 16 characters
```

## Adding a provider

Implement `PaymentProvider` (`apps/api/src/modules/payments/payment-provider.ts`) and bind it to
`PAYMENT_PROVIDER`. `PaymentService` contains no Razorpay-specific code.
