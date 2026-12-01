import { expect, test } from '@playwright/test';

test('the app boots under /aidle/', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'AIdle' })).toBeVisible();
});
