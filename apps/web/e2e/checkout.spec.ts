import {
  addToCart,
  confirmPayment,
  endPayment,
  expect,
  fillAddress,
  PASSWORD,
  register,
  test,
} from './support/shop.ts';

test('an anonymous cart survives registration, checkout and payment @phone', async ({
  page,
  isMobile,
}) => {
  await addToCart(page, 'retro-trainer');
  if (isMobile) {
    await page.getByRole('button', { name: 'View cart' }).click();
  } else {
    await expect(page.getByRole('dialog')).toContainText('Added Retro Trainer');
  }
  await page.getByRole('link', { name: 'Checkout', exact: true }).click();

  await expect(page.getByText('Sign in to check out. Your cart is kept.')).toBeVisible();
  await register(page);

  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText('Retro Trainer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place order' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page.getByRole('heading', { name: 'Pay for your order' })).toBeVisible();
  await expect(page.getByText('left to pay')).toBeVisible();
  const pay = page.getByRole('button', { name: /^Pay ₹/ });

  await pay.click();
  await endPayment(page, 'closed');
  await expect(page.getByText('You closed the payment window')).toBeVisible();

  await pay.click();
  await endPayment(page, 'declined');
  await expect(page.getByText('Your payment didn’t go through')).toBeVisible();

  await page.getByRole('button', { name: 'Try again' }).click();
  const payment = await endPayment(page, 'paid');
  // Razorpay's window saying "paid" proves nothing until the webhook arrives.
  await expect(page.getByText('Confirming your payment')).toBeVisible();
  await confirmPayment(payment);
  await expect(page.getByRole('heading', { name: 'Thanks, your order is in.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();
});

test('the cart follows changes and takes back what the server refuses', async ({ page }) => {
  await addToCart(page, 'insulated-tumbler');
  await page.getByRole('link', { name: 'View cart' }).click();
  const more = page.getByRole('button', { name: 'Increase quantity' });
  await more.click();
  await more.click();
  await more.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4 items');
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4 items');

  await page.route('**/api/v1/cart/items/*', (route) => route.abort());
  await more.click();
  await expect(page.getByText('Couldn’t update your cart')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4 items');

  await page.unroute('**/api/v1/cart/items/*');
  await page.getByRole('button', { name: 'Remove Insulated Tumbler' }).click();
  await expect(page.getByRole('heading', { name: 'Your cart is empty' })).toBeVisible();
});

test('forms say what to fix, and sign-in returns to the page asked for', async ({ page }) => {
  await page.goto('/checkout');
  await expect(page).toHaveURL('/sign-in?next=%2Fcheckout');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByRole('heading', { name: 'Create an account' }).waitFor();
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Fix the 3 fields below to continue.')).toBeVisible();
  await expect(page.getByText('Use at least 10 characters. You have 5.')).toBeVisible();
  const email = await register(page);
  await expect(page).toHaveURL(/\/checkout$/);

  await page.context().clearCookies();
  await page.goto('/register');
  await page.getByLabel('Name').fill('Someone');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/already exists/)).toBeVisible();

  await page.goto('/sign-in?next=//evil.example');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That email and password don’t match.')).toBeVisible();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
});

test('an unpaid order can be cancelled', async ({ page }) => {
  await page.goto('/register');
  await register(page);
  await expect(page).toHaveURL('/');
  await addToCart(page, 'insulated-tumbler');
  await page.getByRole('link', { name: 'Checkout', exact: true }).click();
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Place order' }).click();
  await page.getByRole('button', { name: 'Cancel this order' }).click();
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByRole('heading', { name: 'This order is cancelled' })).toBeVisible();
});
