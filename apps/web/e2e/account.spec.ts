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

test('private pages ask to sign in first', async ({ page }) => {
  for (const path of ['/account/orders', '/agent-checkouts/x', '/admin']) {
    await page.goto(path);
    await expect(page).toHaveURL(`/sign-in?next=${encodeURIComponent(path)}`);
  }
});

test('name and password can be changed', async ({ page }) => {
  await page.goto('/register?next=/account/profile');
  const email = await register(page);
  await page.getByLabel('Name').fill('Priya S.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password').fill('another-long-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Current password is incorrect.')).toBeVisible();
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText(/^Password changed/)).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/sign-in?next=/account/profile');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('another-long-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('Priya S.');
});

test('addresses can be added, changed, made default and deleted', async ({ page }) => {
  await page.goto('/register?next=/account/addresses');
  await register(page);
  for (const label of ['Home', 'Work']) {
    await page.getByRole('button', { name: 'Add address' }).click();
    await fillAddress(page, label);
  }
  await expect(page.getByText('2 of 20 addresses')).toBeVisible();
  await page.getByRole('button', { name: 'Make Work the default' }).click();
  await expect(page.getByRole('button', { name: 'Make Home the default' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Home' }).click();
  await page.getByRole('dialog').getByLabel('City').fill('Mumbai');
  await page.getByRole('button', { name: 'Save address' }).click();
  await expect(page.getByText('Mumbai, Maharashtra 411045, India')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Home' }).click();
  await page.getByRole('button', { name: 'Delete address' }).click();
  await expect(page.getByText('1 of 20 addresses')).toBeVisible();
});

test('a paid order shows up in the history @phone', async ({ page }) => {
  await page.goto('/register?next=/account/orders');
  await register(page);
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await addToCart(page, 'insulated-tumbler');
  await page.goto('/checkout');
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/pay$/);

  await page.goto('/account/orders');
  await page.getByRole('link', { name: /^CZ-/ }).click();
  await page.getByRole('link', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await confirmPayment(await endPayment(page, 'paid'));
  await expect(page.getByRole('heading', { name: 'Thanks, your order is in.' })).toBeVisible();
  await page.getByRole('link', { name: 'View order' }).click();
  await expect(page).toHaveURL(/\/account\/orders\//);
  await expect(page.getByRole('heading', { name: 'Status history' })).toBeVisible();
  await expect(page.getByText(/· Razorpay$/)).toBeVisible();

  await page.getByRole('link', { name: 'Orders', exact: true }).last().click();
  await page.getByRole('link', { name: 'Expired' }).click();
  await expect(page.getByRole('heading', { name: 'No orders with this status' })).toBeVisible();
  await page.getByRole('link', { name: 'Paid', exact: true }).click();
  await expect(page.getByRole('link', { name: /^CZ-/ })).toBeVisible();
});
