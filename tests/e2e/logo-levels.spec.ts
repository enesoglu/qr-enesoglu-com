import { expect, test } from '@playwright/test';

test('a logo switches off only the levels it breaks and offers one that works', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Text or URL').fill('https://enesoglu.com');
  await page.getByRole('button', { name: /Logo/ }).click();
  await page.getByLabel('Upload logo').setInputFiles({
    name: 'mark.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#d61f34"/></svg>',
    ),
  });
  await page.getByLabel(/^Logo size/).fill('30');
  await page.getByLabel(/^Logo padding/).fill('0');
  await page.getByRole('button', { name: /Advanced/ }).click();

  // The largest logo without padding: M still reads, L does not.
  const levels = page.getByRole('combobox', { name: /Error correction/ });
  await expect(levels.locator('option[value="L"]')).toBeDisabled();
  await expect(levels.locator('option[value="M"]')).toBeEnabled();
  await expect(
    page.getByText(/With this logo our test cannot read level L\./),
  ).toBeVisible();
  await levels.selectOption('M');

  // Padding covers more of the code, so M stops working and the page says so.
  await page.getByLabel(/^Logo padding/).fill('1');
  const advice = page.getByText(/could not read it at level M/);
  await expect(advice).toBeVisible();
  await expect(page.getByRole('button', { name: /^Download/ })).toBeEnabled();
  await page.getByRole('button', { name: /^Use level/ }).click();
  await expect(advice).toBeHidden();
  await expect(levels).not.toHaveValue('M');
});
