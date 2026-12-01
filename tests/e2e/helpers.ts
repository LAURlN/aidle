/** Shared helpers for the smoke tests. */
import { expect, type Page, type TestInfo } from '@playwright/test';

/** Phones use the tab bar and sheets; desktop has the rail and the side column. */
export const isPhone = (info: TestInfo): boolean => info.project.name !== 'desktop';

/** Fails the test on uncaught page errors and console errors. Call before `page.goto`. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Opens a dev fixture (never touches real storage). */
export async function openFixture(page: Page, name: string): Promise<void> {
  await page.goto(`./?debug=1&fixture=${name}`);
  await expect(page.locator('main')).toBeVisible();
}

/** Parses the HUD amount of a resource ("7,250" → 7250). */
export async function hudAmount(page: Page, res: string): Promise<number> {
  const text = (await page.getByTestId(`hud-${res}`).locator('button').first().textContent()) ?? '';
  return Number(text.replace(/[^\d.]/g, ''));
}
