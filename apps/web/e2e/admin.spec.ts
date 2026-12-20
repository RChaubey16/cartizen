import { randomUUID } from 'node:crypto';
import {
  addToCart,
  confirmPayment,
  endPayment,
  expect,
  fillAddress,
  register,
  signInAsAdmin,
  test,
} from './support/shop.ts';

test('customers are kept out', async ({ page }) => {
  await page.goto('/register?next=/admin');
  await register(page);
  await expect(
    page.getByRole('heading', { name: 'This area is for administrators' }),
  ).toBeVisible();
});

test('a product goes from draft to the shop and back', async ({ page, browser }) => {
  const id = randomUUID().slice(0, 8);
  const name = `Test Kettle ${id}`;
  const sku = `TK-${id.toUpperCase()}`;
  await signInAsAdmin(page);
  await page.getByRole('link', { name: 'New product' }).click();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByText('Choose a category.')).toBeVisible();
  await expect(page.getByText('Enter an amount such as 7499.00.')).toBeVisible();

  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Description').fill('Pours slowly.');
  await page.getByRole('combobox', { name: 'Category' }).click();
  await page
    .getByRole('option', { name: /^Home & Kitchen ›/ })
    .first()
    .click();
  await page.getByLabel('SKU').fill(sku);
  await page.getByLabel('Variant name').fill('Black');
  await page.getByLabel('Price').fill('3,250.50');
  await page.getByLabel('Starting stock').fill('3');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('₹3,250.50')).toBeVisible();

  await page.getByRole('button', { name: 'Add image by URL' }).click();
  await page.getByLabel('URL of image 1').fill('http://picsum.photos/seed/kettle/800');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Use an https:// address.')).toBeVisible();
  await page.getByLabel('URL of image 1').fill('https://picsum.photos/seed/kettle/800');
  await page.getByLabel('Description').fill('Pours slowly and evenly.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved')).toBeVisible();

  await page.getByRole('button', { name: 'Add variant' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('SKU').fill(sku);
  await dialog.getByLabel('Variant name').fill('Copper');
  await dialog.getByRole('button', { name: 'Add variant' }).click();
  await expect(dialog.getByText('Another variant uses this SKU.')).toBeVisible();
  await dialog.getByLabel('SKU').fill(`${sku}-C`);
  await dialog.getByRole('button', { name: 'Add variant' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('switch', { name: 'Sell Copper' }).click();
  await expect(page.getByRole('switch', { name: 'Sell Copper' })).not.toBeChecked();

  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Visible in the shop')).toBeVisible();
  const href = await page.getByRole('link', { name: 'View in shop' }).getAttribute('href');

  const shopper = await browser.newPage();
  await shopper.goto(href ?? '');
  await expect(shopper.getByRole('heading', { name })).toBeVisible();
  await expect(shopper.getByText('Pours slowly and evenly.')).toBeVisible();
  await expect(shopper.getByText('only 3 left').first()).toBeVisible();

  await page.getByRole('link', { name: 'Adjust stock of Black' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByLabel('Amount').fill('4');
  await expect(page.getByText('There are only 3.')).toBeVisible();
  await page.getByLabel('Amount').fill('1');
  await page.getByLabel('Note (optional)').fill('Dented');
  await page.getByRole('button', { name: 'Save adjustment' }).click();
  await expect(page.getByRole('row', { name: /−1 2 Damage — Asha Admin Dented/ })).toBeVisible();

  await page.getByRole('link', { name }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('button', { name: 'Archive product' }).click();
  await expect(page.getByText('Not visible in the shop')).toBeVisible();
  await shopper.goto(href ?? '');
  await expect(shopper.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
  await shopper.close();

  await page.goto('/admin/products');
  await page.getByRole('searchbox').fill(sku);
  await expect(page).toHaveURL(new RegExp(`q=${sku}`));
  await expect(page.getByText('1 product', { exact: true })).toBeVisible();
});

test('categories can be created, moved and deleted', async ({ page }) => {
  const name = `Climbing ${randomUUID().slice(0, 6)}`;
  await signInAsAdmin(page, '/admin/categories');
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('combobox', { name: 'Parent' }).click();
  await page.getByRole('option', { name: 'Outdoor' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const up = page.getByRole('button', { name: `Move ${name} up` });
  await expect(page.getByRole('button', { name: `Move ${name} down` })).toBeDisabled();
  await up.click();
  await expect(page.getByRole('button', { name: `Move ${name} down` })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Delete Outdoor' })).toBeDisabled();
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await page.getByRole('button', { name: 'Delete category' }).click();
  await expect(up).toBeHidden();
});

test('a paid order is fulfilled, and the customer sees it', async ({ page, browser }) => {
  await page.goto('/register?next=/products/insulated-tumbler');
  const email = await register(page);
  await addToCart(page, 'insulated-tumbler');
  await page.getByRole('link', { name: 'Checkout', exact: true }).click();
  await page.getByRole('button', { name: 'Add an address' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Place order' }).click();
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await confirmPayment(await endPayment(page, 'paid'));
  await page.getByRole('heading', { name: 'Thanks, your order is in.' }).waitFor();

  const context = await browser.newContext();
  const admin = await context.newPage();
  await signInAsAdmin(admin, '/admin/orders');
  await admin.getByRole('searchbox').fill(email);
  await admin
    .getByRole('row', { name: new RegExp(email) })
    .getByRole('link')
    .click();
  await expect(admin.getByRole('button', { name: 'Cancel order' })).toBeHidden();
  await admin.getByLabel('Note (optional)').fill('Sent with a courier');
  await admin.getByRole('button', { name: 'Mark as fulfilled' }).click();
  await expect(admin.getByText('Marked fulfilled')).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Mark as fulfilled' })).toBeHidden();

  await admin.goto('/admin/audit-log?entityType=order');
  const entry = admin.getByRole('listitem').filter({ hasText: 'Sent with a courier' });
  await expect(entry.getByText('Order marked fulfilled')).toBeVisible();
  await context.close();

  await page.getByRole('link', { name: 'View order' }).click();
  await expect(page).toHaveURL(/\/account\/orders\//);
  await page.reload();
  await expect(page.getByText(/Sent with a courier$/)).toBeVisible();
});
