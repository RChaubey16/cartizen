import { createHmac, randomUUID } from 'node:crypto';
import { expect, type Page, test as base } from '@playwright/test';
import { ADMIN, API_URL, WEBHOOK_SECRET } from './env.ts';
import { clearRateLimits } from './redis.ts';

export const PASSWORD = 'a-long-test-password';

/** Stands in for Razorpay's window: the test decides how it ends. */
const FAKE_WINDOW = `
  window.Razorpay = class {
    constructor(options) { this.options = options; this.handlers = {}; }
    on(event, handler) { this.handlers[event] = handler; }
    open() { window.payment = this; }
  };
`;

/** Every test gets Razorpay's script replaced and fails on an uncaught page error. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://checkout.razorpay.com/**', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: FAKE_WINDOW }),
    );
    await provide(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

/**
 * Creates an account through the register page.
 *
 * @param page - The page, already showing the register or sign-in form.
 * @returns The new account's email address.
 */
export async function register(page: Page): Promise<string> {
  await clearRateLimits();
  const email = `shopper-${randomUUID().slice(0, 8)}@e2e.example`;
  if (!page.url().includes('/register')) {
    await page.getByRole('link', { name: 'Create an account' }).click();
  }
  // Both forms have a password field, so wait until the right one is there.
  await page.getByRole('heading', { name: 'Create an account' }).waitFor();
  await page.getByLabel('Name').fill('Priya Sharma');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL((url) => url.pathname !== '/register');
  return email;
}

/**
 * Opens a product, chooses the first size that can be bought, and adds it to the cart.
 *
 * @param page - The page.
 * @param slug - The product's slug.
 * @returns Resolves once the cart has it.
 */
export async function addToCart(page: Page, slug: string): Promise<void> {
  await page.goto(`/products/${slug}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  const size = page.getByRole('group', { name: /^Size/ });
  if (await size.isVisible()) {
    await size.locator('button:enabled:not([aria-label*="sold out"])').first().click();
  }
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
}

/**
 * Fills in and saves the address form, which must be open.
 *
 * @param page - The page.
 * @param label - The address's label.
 * @returns Resolves once the form has closed.
 */
export async function fillAddress(page: Page, label = 'Home'): Promise<void> {
  const form = page.getByRole('dialog');
  await form.getByLabel('Label (optional)').fill(label);
  await form.getByLabel('Recipient').fill('Priya Sharma');
  await form.getByLabel('Phone').fill('+91 98200 12345');
  await form.getByLabel('Address line 1').fill('14 Palm Grove, Baner Road');
  await form.getByLabel('City').fill('Pune');
  await form.getByLabel('Postal code').fill('411045');
  await form.getByLabel('State').fill('Maharashtra');
  await form.getByRole('button', { name: 'Save address' }).click();
  await expect(form).toBeHidden();
}

/**
 * Ends the open payment window the way a customer or Razorpay would.
 *
 * @param page - The page.
 * @param how - Paid, closed without paying, or closed after a declined payment.
 * @returns The Razorpay order id and amount that the window was opened with.
 */
export async function endPayment(
  page: Page,
  how: 'paid' | 'closed' | 'declined',
): Promise<{ orderId: string; amount: number }> {
  await page.waitForFunction(() => 'payment' in window);
  return page.evaluate((ending) => {
    const holder = window as unknown as {
      payment?: {
        options: {
          order_id: string;
          amount: number;
          handler: () => void;
          modal: { ondismiss: () => void };
        };
        handlers: Record<string, () => void>;
      };
    };
    const { payment } = holder;
    if (!payment) throw new Error('the payment window is not open');
    delete holder.payment;
    if (ending === 'paid') payment.options.handler();
    if (ending === 'declined') payment.handlers['payment.failed']?.();
    if (ending !== 'paid') payment.options.modal.ondismiss();
    return { orderId: payment.options.order_id, amount: payment.options.amount };
  }, how);
}

/**
 * Sends the signed webhook with which Razorpay reports a received payment.
 *
 * @param payment - The Razorpay order id and the amount in minor units.
 * @returns Resolves once the API has accepted it.
 */
export async function confirmPayment(payment: { orderId: string; amount: number }): Promise<void> {
  const body = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: `pay_${randomUUID().replaceAll('-', '').slice(0, 14)}`,
          order_id: payment.orderId,
          amount: payment.amount,
          currency: 'INR',
        },
      },
    },
  });
  const response = await fetch(`${API_URL}/api/v1/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-event-id': randomUUID(),
      'x-razorpay-signature': createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex'),
    },
    body,
  });
  expect(response.status).toBe(200);
}

/**
 * Calls an MCP tool the way a connected agent does.
 *
 * @param token - The agent's access token.
 * @param name - The tool.
 * @param args - Its input.
 * @returns The tool's structured result.
 */
export async function agentCall<T>(
  token: string,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch(`${API_URL}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  const text = await response.text();
  // The answer is JSON, or one server-sent event that holds it.
  const json = /^data: (\{.*\})$/m.exec(text)?.[1] ?? text;
  const { result } = JSON.parse(json) as { result?: { structuredContent?: T; isError?: boolean } };
  if (!result?.structuredContent || result.isError) throw new Error(`${name} failed: ${text}`);
  return result.structuredContent;
}

/**
 * Creates an access token through the account page.
 *
 * @param page - A signed-in page.
 * @param name - The token's name.
 * @returns The secret.
 */
export async function createToken(page: Page, name: string): Promise<string> {
  await clearRateLimits();
  await page.goto('/account/access-tokens?create');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create token' }).click();
  await expect(page.getByRole('heading', { name: `“${name}” is ready` })).toBeVisible();
  const token = await page.getByRole('dialog').getByText(/^ctz_/).textContent();
  await page.getByRole('button', { name: 'I’ve copied it' }).click();
  return token ?? '';
}

/**
 * Signs in as the administrator that the test setup created.
 *
 * @param page - The page.
 * @param next - The admin page to open.
 * @returns Resolves once the page is open.
 */
export async function signInAsAdmin(page: Page, next = '/admin'): Promise<void> {
  await clearRateLimits();
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(next);
}
