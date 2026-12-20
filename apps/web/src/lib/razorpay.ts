import type { Order, PaymentSession } from '@cartizen/contracts';

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

type RazorpayWindow = {
  open: () => void;
  on: (event: 'payment.failed', handler: () => void) => void;
};
type RazorpayOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email?: string; contact: string };
  handler: () => void;
  modal: { ondismiss: () => void };
};
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayWindow;
  }
}

let loading: Promise<void> | undefined;

/**
 * Loads Razorpay's script, once. Only the payment page needs it.
 *
 * @returns Resolves once the payment window can be opened; rejects when it can't be loaded.
 */
function loadScript(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error('Razorpay could not be loaded'));
    };
    document.head.append(script);
  });
  return loading;
}

/** How the payment window was left. None of these prove that money has arrived. */
export type PaymentOutcome = 'submitted' | 'failed' | 'closed';

/**
 * Opens Razorpay's window and waits until the customer is done with it. A declined payment
 * can be tried again inside the window, so "failed" is only reported once it closes.
 *
 * @param session - The payment, as registered by the API.
 * @param order - The order, to fill in the customer's contact details.
 * @param email - The customer's email address.
 * @returns How the window was left.
 */
export async function openPaymentWindow(
  session: PaymentSession,
  order: Order,
  email: string | undefined,
): Promise<PaymentOutcome> {
  await loadScript();
  const { Razorpay } = window;
  if (!Razorpay) throw new Error('Razorpay could not be loaded');
  return new Promise((resolve) => {
    let declined = false;
    const payment = new Razorpay({
      key: session.keyId,
      order_id: session.providerOrderId,
      amount: session.amount.amount,
      currency: session.amount.currency,
      name: 'Cartizen',
      description: `Order ${order.orderNumber}`,
      prefill: {
        name: order.shippingAddress.recipientName,
        contact: order.shippingAddress.phone,
        ...(email ? { email } : {}),
      },
      handler: () => resolve('submitted'),
      modal: { ondismiss: () => resolve(declined ? 'failed' : 'closed') },
    });
    payment.on('payment.failed', () => {
      declined = true;
    });
    payment.open();
  });
}
