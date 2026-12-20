import type { Page } from '@playwright/test';
import { agentCall, createToken, expect, fillAddress, register, test } from './support/shop.ts';

type Checkout = { checkoutId: string; confirmUrl: string; status: string };

/**
 * Lets an agent fill the cart and prepare a checkout.
 *
 * @param token - The agent's access token.
 * @returns The prepared checkout.
 */
async function agentShops(token: string): Promise<Checkout> {
  const { variants } = await agentCall<{ variants: { id: string }[] }>(
    token,
    'get_product_details',
    { product: 'insulated-tumbler' },
  );
  await agentCall(token, 'add_item_to_cart', { variantId: variants[0]?.id });
  return agentCall<Checkout>(token, 'begin_checkout');
}

/**
 * Registers and connects an agent.
 *
 * @param page - The page.
 * @returns The agent's access token.
 */
async function connectAgent(page: Page): Promise<string> {
  await page.goto('/register?next=/account/access-tokens');
  await register(page);
  await expect(page.getByRole('heading', { name: 'No access tokens' })).toBeVisible();
  return createToken(page, 'Claude on my laptop');
}

test('an agent prepares a checkout and the user confirms it @phone', async ({ page }) => {
  const token = await connectAgent(page);
  const first = await agentShops(token);
  const second = await agentCall<Checkout>(token, 'begin_checkout');

  await page.goto(first.confirmUrl);
  await expect(page.getByRole('heading', { name: 'There’s a newer checkout' })).toBeVisible();
  await page.getByRole('link', { name: 'Open the newer one' }).click();
  await expect(page).toHaveURL(second.confirmUrl);
  await expect(page.getByText('Nothing has been ordered yet.')).toBeVisible();

  await expect(page.getByRole('button', { name: 'Confirm order' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await expect(page.getByRole('heading', { name: 'Pay for your order' })).toBeVisible();

  await page.goto(second.confirmUrl);
  await page.getByRole('link', { name: 'View order' }).click();
  await expect(page.getByText('Prepared by an agent')).toBeVisible();
});

test('a checkout can be rejected, or go stale', async ({ page }) => {
  const token = await connectAgent(page);
  const first = await agentShops(token);
  await page.goto('/');
  await page.getByRole('link', { name: 'Review checkout' }).click();
  await expect(page).toHaveURL(first.confirmUrl);
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByRole('button', { name: 'Reject checkout' }).click();
  await expect(page.getByRole('heading', { name: 'You rejected this checkout' })).toBeVisible();

  const second = await agentShops(token);
  await page.goto(second.confirmUrl);
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await agentShops(token).catch(() => undefined);
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await expect(page.getByRole('heading', { name: 'There’s a newer checkout' })).toBeVisible();
});

test('a changed cart can’t be confirmed', async ({ page }) => {
  const token = await connectAgent(page);
  const { confirmUrl } = await agentShops(token);
  const { items } = await agentCall<{ items: { itemId: string }[] }>(token, 'get_cart');
  await agentCall(token, 'update_cart_item', { itemId: items[0]?.itemId, quantity: 3 });
  await page.goto(confirmUrl);
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await expect(
    page.getByRole('heading', { name: 'Something changed since it was prepared' }),
  ).toBeVisible();
});

test('a revoked token stops working', async ({ page }) => {
  const token = await connectAgent(page);
  await agentCall(token, 'get_cart');
  await page.getByRole('button', { name: 'Revoke Claude on my laptop' }).click();
  await page.getByRole('button', { name: 'Revoke token' }).click();
  await expect(page.getByText('Revoked', { exact: true }).locator('visible=true')).toBeVisible();
  await expect(agentCall(token, 'get_cart')).rejects.toThrow();
});
