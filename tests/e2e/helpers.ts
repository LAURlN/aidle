/** Shared helpers for the smoke tests. */
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';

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

/**
 * Clicks `button` `clicks` times and asserts its viewport position stays put
 * (same y within 1 px, and same x within 1 px unless `checkX` is false).
 */
export async function expectStationaryClicks(button: Locator, clicks: number, { checkX = true } = {}): Promise<void> {
  await expect(button).toBeVisible();
  await button.scrollIntoViewIfNeeded();
  const initial = await button.boundingBox();
  expect(initial).not.toBeNull();
  for (let i = 0; i < clicks; i++) {
    await button.click();
    const next = await button.boundingBox();
    expect(next).not.toBeNull();
    expect(Math.abs(next!.y - initial!.y), `click ${i + 1}: button y shifted from ${initial!.y} to ${next!.y}`).toBeLessThanOrEqual(1);
    if (checkX) {
      expect(Math.abs(next!.x - initial!.x), `click ${i + 1}: button x shifted from ${initial!.x} to ${next!.x}`).toBeLessThanOrEqual(1);
    }
  }
}
