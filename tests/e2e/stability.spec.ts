/**
 * UI stability and navigation tests:
 * - Action buttons stay stationary under the cursor across repeated clicks.
 * - Research › Papers opens on the earliest actionable column and remembers
 *   the player's horizontal scroll across tab switches.
 */
import { expect, test } from '@playwright/test';
import { expectStationaryClicks, isPhone, openFixture, watchErrors } from './helpers.ts';

test('Infra Fleet: buying gaming cards from empty deliveries never moves the Buy button', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'research');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-infra').click();
  const buy = page.getByTestId('card-gpu_g1').getByRole('button', { name: /^Buy 1 Gaming card I/ });
  await expectStationaryClicks(buy, 3);
  await expect(page.getByRole('region', { name: 'Deliveries' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Research Talent: repeated hiring keeps the Hire button stationary', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'talent');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-research').click();
  await page.getByTestId('tab-research_talent').click();
  const hire = page.getByTestId('role-research').getByRole('button', { name: /^Hire 1 Researcher/ });
  await expectStationaryClicks(hire, 3);
  await expect(page.getByTestId('role-research')).toContainText('joining');
  expect(errors).toEqual([]);
});

test('Lab Training: queuing runs and starting experiments never shift controls', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'training');
  await page.getByTestId('pause').click();
  const queueBtn = page.getByTestId('queue-run');
  await expectStationaryClicks(queueBtn, 2);

  await openFixture(page, 'fresh');
  await page.getByTestId('pause').click();
  const row = page.getByTestId('experiment-lr_sweep');
  await row.scrollIntoViewIfNeeded();
  const before = await row.boundingBox();
  expect(before).not.toBeNull();
  await page.getByTestId('experiment-start-lr_sweep').click();
  await expect(page.getByTestId('experiment-active')).toBeVisible();
  const after = await row.boundingBox();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Lab Data: crawling and signing licences keep buttons stationary', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'data');
  await page.getByTestId('pause').click();
  await page.getByTestId('tab-lab_data').click();
  await expectStationaryClicks(page.getByRole('button', { name: /^Crawl 5\s?%/ }), 3);
  await expectStationaryClicks(page.getByTestId('source-code_repos').getByRole('button', { name: /^Sign / }), 3);
  expect(errors).toEqual([]);
});

test('Market Products: launching a model keeps the Launch button stationary', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'market');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-market').click();
  await page.getByTestId('tab-market_products').click();
  const launch = page.getByTestId('launch-go');
  await expect(launch).toBeEnabled();
  await launch.scrollIntoViewIfNeeded();
  const before = await launch.boundingBox();
  expect(before).not.toBeNull();
  await launch.click();
  await expect(page.getByRole('region', { name: 'On sale' })).toContainText('Chatterbox 2 Mini API');
  const after = await launch.boundingBox();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Research Papers: opens on earliest actionable column and remembers manual scroll', async ({ page }, info) => {
  test.skip(isPhone(info), 'Horizontal DAG scrolling applies to wide panes');
  const errors = watchErrors(page);
  await openFixture(page, 'talent');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-research').click();

  const scroller = page.getByTestId('papers-scroll');
  await expect(scroller).toBeVisible();
  const metrics = await scroller.evaluate((el) => ({ left: el.scrollLeft, max: el.scrollWidth - el.clientWidth }));
  expect(metrics.max).toBeGreaterThan(100);
  // Not jumped to the far right end.
  expect(metrics.left).toBeLessThan(metrics.max - 50);

  // The earliest open affordable paper (batchnorm in 2015) is visible inside the scroll viewport.
  const paper = page.getByTestId('paper-batchnorm');
  const [sBox, pBox] = await Promise.all([scroller.boundingBox(), paper.boundingBox()]);
  expect(sBox && pBox).toBeTruthy();
  expect(pBox!.x).toBeGreaterThanOrEqual(sBox!.x - 1);
  expect(pBox!.x + pBox!.width).toBeLessThanOrEqual(sBox!.x + sBox!.width + 1);

  // Manual scroll is remembered across tab switches.
  const target = Math.min(metrics.max, 180);
  await scroller.evaluate((el, x) => {
    el.scrollLeft = x;
  }, target);
  await page.waitForTimeout(100);
  await page.getByTestId('tab-research_talent').click();
  await page.getByTestId('tab-research_papers').click();
  await expect.poll(() => scroller.evaluate((el) => Math.round(el.scrollLeft))).toBe(Math.round(target));
  expect(errors).toEqual([]);
});
