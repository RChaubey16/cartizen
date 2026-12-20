import { expect, test } from './support/shop.ts';

test('filters, sorts and pages live in the address', async ({ page }) => {
  await page.goto('/categories/footwear');
  await page.getByRole('checkbox', { name: 'In stock only' }).check();
  await expect(page).toHaveURL(/inStock=true/);

  // Typing the second price must not be interrupted by the first one being applied.
  await page.getByLabel('Lowest price in rupees').fill('9000');
  await page.getByLabel('Highest price in rupees').pressSequentially('100', { delay: 40 });
  await page.keyboard.press('Enter');
  await expect(page.getByText('Minimum must be lower than maximum.')).toBeVisible();
  await page.getByLabel('Highest price in rupees').fill('9,500');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/min=9000&max=9500/);

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(/footwear$/);
  await expect(page.getByLabel('Lowest price in rupees')).toHaveValue('');

  await page.getByLabel('Sort by').click();
  await page.getByRole('option', { name: 'Price: low to high' }).click();
  await expect(page).toHaveURL(/sort=price_asc/);
  await page.reload();
  await expect(page.getByLabel('Sort by')).toHaveText('Price: low to high');
});

test('search finds products, and says so when it finds none', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search products' }).fill('bottle');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('“bottle”');
  await expect(page.getByText('Filter Water Bottle')).toBeVisible();

  await page.goto('/search?q=zzzzqq');
  await expect(page.getByRole('heading', { name: 'No results' })).toBeVisible();
});

test('choosing a size is asked for before buying', async ({ page }) => {
  await page.goto('/products/retro-trainer');
  await page.getByRole('button', { name: 'Choose a size' }).first().click();
  const size = page.getByRole('group', { name: /^Size/ });
  await expect(size.locator(':focus')).toHaveCount(1);
  await size.locator('button:enabled').first().click();
  await expect(page.getByRole('button', { name: 'Add to cart' }).first()).toBeVisible();
});

test('filters on a phone wait for "Show results" @phone', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/categories/footwear');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('radio', { name: /Boots/ }).check();
  await expect(page).toHaveURL(/footwear$/);
  await page.getByRole('button', { name: /^Show \d+ results/ }).click();
  await expect(page).toHaveURL(/boots/);
});

test('unknown addresses get a 404 page', async ({ page }) => {
  await page.goto('/products/no-such-product');
  await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
  const response = await page.goto('/no/such/page');
  expect(response?.status()).toBe(404);
});
