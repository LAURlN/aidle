/**
 * Smoke tests: the production build under /aidle/, on desktop (1440×900),
 * Pixel 7 and (in the deploy workflow) iPhone. Each test starts from a dev
 * fixture, so it never depends on, or writes to, a real save; the save test
 * is the one exception and uses the page's own fresh storage.
 */
import { expect, test } from '@playwright/test';
import { hudAmount, isPhone, openFixture, watchErrors } from './helpers.ts';

test('picking an experiment runs it, opens details, and can be cancelled', async ({ page }, info) => {
  const errors = watchErrors(page);
  await openFixture(page, 'fresh');
  await page.getByTestId('pause').click();
  await expect(page.getByTestId('experiment-lr_sweep')).toBeVisible();
  await page.getByTestId('experiment-lr_sweep').getByRole('button', { name: /Details$/ }).click();
  await expect(page.getByTestId('inspector')).toContainText('Learning-rate sweep');
  if (isPhone(info)) await page.keyboard.press('Escape');
  await page.getByTestId('experiment-start-lr_sweep').click();
  await expect(page.getByTestId('experiment-active')).toContainText('Running');
  await page.getByTestId('experiment-cancel').click();
  await expect(page.getByTestId('experiment-active')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a stat explains its modifiers on tap or click', async ({ page }) => {
  await openFixture(page, 'research');
  await page.getByTestId('hub-lab').click();
  await page.getByTestId('tab-lab_training').click();
  await page.getByTestId('stat-insight.rate').getByRole('button').click();
  const tip = page.getByRole('tooltip');
  await expect(tip).toContainText('Base');
  await expect(tip).toContainText('Experiments');
});

test('pause stops the clock; resuming continues from the same point', async ({ page }) => {
  await openFixture(page, 'research');
  await page.getByTestId('pause').click();
  const a = await hudAmount(page, 'insight');
  await page.waitForTimeout(600);
  expect(await hudAmount(page, 'insight')).toBe(a);
  await page.getByTestId('pause').click();
  await expect.poll(() => hudAmount(page, 'insight')).toBeGreaterThan(a);
});

test('a decision opens as a forced pop-up, pauses the game, and auto-resumes on choice', async ({ page }) => {
  await openFixture(page, 'decision');
  await expect(page.getByTestId('pause')).toHaveAttribute('aria-pressed', 'true');
  const modal = page.getByTestId('decision-modal');
  await expect(modal).toBeVisible();
  const card = page.getByTestId('decision-card');
  await expect(card).toContainText('Glyph wants to buy you');
  // Escape cannot dismiss a forced decision pop-up.
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  await card.getByRole('button', { name: /^Decline/ }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('pause')).toHaveAttribute('aria-pressed', 'false');
});

test('every unlocked hub and panel opens without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'late');
  for (const hub of ['lab', 'research', 'market', 'infra', 'world']) {
    await page.getByTestId(`hub-${hub}`).click();
    const tabs = page.getByRole('tab');
    const n = await tabs.count();
    for (let i = 0; i < n; i++) await tabs.nth(i).click();
  }
  await page.getByTestId('hub-world').click();
  await page.getByTestId('tab-world_feed').click();
  await expect(page.getByTestId('feed-post').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('export → import round-trips the save', async ({ page }) => {
  await openFixture(page, 'early');
  await page.getByTestId('pause').click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('save-slots')).toBeVisible();
  await page.getByTestId('lab-rename-input').fill('Custom Lab');
  await page.getByTestId('lab-rename-save').click();
  await expect(page.getByTestId('save-slot-0')).toContainText('Custom Lab');
  await page.getByTestId('export-copy').click();
  const text = await page.getByTestId('export-text').inputValue();
  expect(text.startsWith('AIDLE1:')).toBe(true);
  await expect(page.getByTestId('experiment-active')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await page.locator('[data-testid^="experiment-start-"]').first().click();
  await expect(page.getByTestId('experiment-active')).toBeVisible();

  await page.getByTestId('open-settings').click();
  await page.getByTestId('import-text').fill(text);
  await expect(page.getByTestId('import-preview')).toContainText('played');
  await page.getByTestId('import-confirm').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('experiment-active')).toHaveCount(0);
});

test('progress is saved and restored on reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('new-lab-modal')).toBeVisible();
  await page.getByTestId('setup-lab-name').fill('Reload Lab');
  await page.getByTestId('setup-difficulty').getByRole('button', { name: 'Hard' }).click();
  await page.getByTestId('setup-start').click();
  await expect(page.getByTestId('new-lab-modal')).toBeHidden();
  await page.getByTestId('pause').click();
  await page.getByTestId('experiment-start-lr_sweep').click();
  await expect(page.getByTestId('experiment-active')).toContainText('Learning-rate sweep');
  const before = await hudAmount(page, 'insight');
  // Hiding the page saves immediately (the same path as closing it).
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.reload();
  await expect(page.getByTestId('new-lab-modal')).toBeHidden();
  await expect(page.getByTestId('experiment-active')).toContainText('Learning-rate sweep');
  expect(await hudAmount(page, 'insight')).toBe(before);
});

test('Finance shows the cash chart, the P&L and the round builder; a cell previews its round', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'hype');
  await page.getByTestId('hub-market').click();
  await page.getByTestId('tab-market_finance').click();
  await expect(page.getByRole('img', { name: /^Cash .* now/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Profit and loss' })).toContainText('Payroll');
  await page.getByRole('table').getByRole('button').first().click();
  await expect(page.getByTestId('round-preview')).toContainText('post-money');
  expect(errors).toEqual([]);
});

test('World: Heat shows its sources, the Board its seats, and a term opens the Lab Notebook', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'world');
  await page.getByTestId('hub-world').click();
  await page.getByTestId('tab-world_heat').click();
  expect(Number(await page.getByTestId('heat-value').textContent())).toBeGreaterThan(0);
  await expect(page.getByTestId('heat-sources')).toContainText('Scandal');
  await page.getByTestId('tab-world_board').click();
  await expect(page.getByTestId('board-confidence')).toBeVisible();
  await expect(page.locator('[data-testid^="seat-"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Board: open in the Lab Notebook' }).click();
  await expect(page.getByTestId('notebook')).toContainText('Investors with a vote');
  expect(errors).toEqual([]);
});

test('an ending stops the game and offers a new one', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'ended');
  const ending = page.getByTestId('ending');
  await expect(ending).toContainText('Bankrupt');
  await page.getByTestId('ending-new-game').click();
  await expect(ending).toBeHidden();
  // The new game is running: a few frames of upkeep may already be paid.
  const cash = await hudAmount(page, 'cash');
  expect(cash).toBeLessThanOrEqual(40000);
  expect(cash).toBeGreaterThan(39900);
  expect(errors).toEqual([]);
});

test('Infra: the rack hall shows idle racks, a card can be ordered and the Split moves by keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'infra');
  await page.getByTestId('hub-infra').click();
  await expect(page.getByRole('img', { name: /Rack hall: .*idle/ })).toBeVisible();
  await page.getByTestId('card-gpu_p').getByRole('button', { name: /^Buy 1 Datacenter P/ }).click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Ordered 1 × Datacenter P' })).toBeVisible();
  await page.getByTestId('tab-infra_compute').click();
  const handle = page.getByRole('slider').first();
  const before = Number(await handle.getAttribute('aria-valuenow'));
  await handle.focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', String(before - 5));
  expect(errors).toEqual([]);
});

test('Training draws the live loss curve; planner shows locked areas and range preview; queuing keeps button still', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'training');
  await page.getByTestId('pause').click();
  await expect(page.getByRole('img', { name: /^Vision 1: .* done, loss/ })).toBeVisible();
  await expect(page.getByText('scaling-law forecast').first()).toBeVisible();
  await expect(page.getByTestId('experiment-active')).toContainText('Waiting for GPU');
  await expect(page.getByTestId('area-locks')).toContainText('Text: needs The Transformer paper');
  await expect(page.getByTestId('area-locks')).toContainText('Image: needs the Latent diffusion paper');
  await expect(page.getByTestId('run-area').getByRole('button', { name: /Text/ })).toBeDisabled();
  await expect(page.getByTestId('pretrain-preview')).toContainText('likely');
  const queueBtn = page.getByTestId('queue-run');
  await queueBtn.scrollIntoViewIfNeeded();
  const beforeBox = await queueBtn.boundingBox();
  await queueBtn.click();
  const afterBox = await queueBtn.boundingBox();
  expect(Math.abs((afterBox?.y ?? 0) - (beforeBox?.y ?? 0))).toBeLessThanOrEqual(2);
  await expect(page.getByRole('region', { name: 'Training queue' })).toContainText('Vision 2');
  // The player names the next run; the field clears once it is queued.
  await page.getByTestId('run-name').fill('Retina');
  await queueBtn.click();
  await expect(page.getByRole('region', { name: 'Training queue' })).toContainText('Retina');
  await expect(page.getByTestId('run-name')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('Plan a run supports RL and Distil once unlocked; Models hides ceilings everywhere', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'portfolio');
  await page.getByTestId('pause').click();
  await page.getByTestId('tab-lab_training').click();
  // Portfolio fixture fills all 3 queue slots; cancel one waiting job to test queuing from Plan a run.
  await page.getByRole('region', { name: 'Training queue' }).getByRole('button', { name: /^Cancel/ }).last().click();
  const kind = page.getByTestId('run-kind');
  await expect(page.getByTestId('focus-picker')).toBeVisible();
  await page.getByTestId('focus-preset-fast').click();
  await kind.getByRole('button', { name: 'Post-train (RL)' }).click();
  await expect(page.getByTestId('rl-preview')).toBeVisible();
  await expect(page.getByTestId('rl-preview')).not.toContainText(/ceiling/i);
  await page.getByTestId('queue-rl').click();
  await expect(page.getByRole('region', { name: 'Training queue' })).toContainText('Post-training');
  await kind.getByRole('button', { name: 'Distil' }).click();
  await expect(page.getByTestId('distill-preview')).toContainText('likely');
  await page.getByTestId('tab-lab_models').click();
  await expect(page.getByRole('region', { name: 'Portfolio' })).not.toContainText(/ceiling|closed/i);
  await expect(page.getByTestId('auto-retire-toggle')).toBeVisible();
  await page.getByTestId('model-m2').click();
  const detail = page.getByTestId('model-detail');
  await expect(detail.getByRole('region', { name: 'Post-training' })).toBeVisible();
  await expect(detail.getByRole('article').first()).toContainText('RL report');
  await expect(detail).not.toContainText(/ceiling|closed/i);
  await detail.getByTestId('model-rename').fill('Hawkeye');
  await detail.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId('model-m2')).toContainText('Hawkeye');
  expect(errors).toEqual([]);
});

test('Data: a crawl is ordered and a garden plot moves by tap, then a weed is pulled', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'data');
  await page.getByTestId('tab-lab_data').click();
  await page.getByRole('button', { name: /^Crawl 5\s?%/ }).click();
  await expect(page.getByText(/crawling/).first()).toBeVisible();
  const first = page.getByTestId('plot-0');
  const last = page.getByTestId('plot-15');
  await expect(last).toHaveAttribute('aria-label', /empty/);
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await last.click();
  await expect(last).toHaveAttribute('aria-label', /Web crawl/);
  await expect(first).toHaveAttribute('aria-label', /empty/);
  await page.locator('[data-testid^="plot-"][data-weed]').first().click();
  await page.getByTestId('pull-weed').click();
  await expect(page.locator('[data-testid^="plot-"][data-weed]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Research: a paper can be read and a researcher hired', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'talent');
  await page.getByTestId('hub-research').click();
  const paper = page.getByTestId('paper-batchnorm');
  await paper.getByRole('button', { name: /^Read Batch norm/ }).click();
  await expect(paper).toHaveAttribute('data-status', 'done');
  await page.getByTestId('papers-filter').getByRole('button', { name: 'Unlock roadmap' }).click();
  await expect(page.getByTestId('unlock-roadmap')).toBeVisible();
  await page.getByTestId('papers-filter').getByRole('button', { name: 'All papers' }).click();
  await page.getByTestId('tab-research_focus').click();
  await expect(page.getByTestId('track-vision_craft')).toBeVisible();
  await page.getByTestId('track-focus-vision_craft').click();
  await expect(page.getByTestId('track-vision_craft')).toContainText('100 %');
  await page.getByTestId('tab-research_talent').click();
  const role = page.getByTestId('role-research');
  await role.getByRole('button', { name: /^Hire 1 Researcher/ }).click();
  await expect(role).toContainText('joining');
  expect(errors).toEqual([]);
});

test('Rivals: leaderboards switch area, a row opens its details, and the chart swaps price for speed', async ({ page }, info) => {
  const errors = watchErrors(page);
  await openFixture(page, 'rivals');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-market').click();
  await page.getByTestId('tab-market_rivals').click();
  await expect(page.getByRole('list', { name: 'Vision leaderboard' })).toBeVisible();
  await page.getByRole('region', { name: 'Leaderboards' }).getByRole('button', { name: /^Text/ }).click();
  const you = page.getByTestId('rank-text-you');
  await expect(you).toContainText('Chatterbox 2');
  await page.getByTestId('rank-text-ajar').click();
  await expect(page.getByTestId('inspector')).toContainText('Text bar');
  if (isPhone(info)) await page.keyboard.press('Escape');
  await expect(page.getByTestId('spec-benchmarks')).toBeVisible();
  await page.getByTestId('spec-track').getByRole('button', { name: /Coding/ }).click();
  const chart = page.getByRole('region', { name: 'Price and smarts' });
  await expect(chart.getByRole('columnheader', { name: 'Per M tokens' })).toBeVisible();
  await chart.getByTestId('pareto-area').getByRole('button', { name: 'Vision' }).click();
  await expect(chart).toContainText('Vision models.');
  await chart.getByTestId('pareto-area').getByRole('button', { name: 'Text' }).click();
  await expect(chart.getByTestId('pareto-class')).toBeVisible();
  await chart.getByTestId('pareto-class').getByRole('button', { name: 'All classes' }).click();
  await chart.getByRole('button', { name: 'Speed' }).click();
  await expect(chart.getByRole('columnheader', { name: 'Speed' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Frontier: opens on Total Artificial Intelligence Index, switches to Price/Speed scatter and Over time', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'rivals');
  await page.getByTestId('pause').click();
  await page.getByTestId('tab-lab_frontier').click();
  // Default view is Total Artificial Intelligence Index (Artificial Analysis style).
  await expect(page.getByTestId('aa-index')).toBeVisible();
  await expect(page.getByTestId('aa-table')).toContainText('PondMind');
  // Clicking your own model in the AI Index opens its model detail sheet.
  await page.locator('[data-testid^="aa-open-"]').first().click();
  await expect(page.getByTestId('model-detail')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('frontier-mode').getByRole('button', { name: 'Price' }).click();
  await expect(page.getByTestId('frontier-price-view')).toBeVisible();
  await expect(page.getByTestId('frontier-price-class')).toBeVisible();
  await page.getByTestId('frontier-mode').getByRole('button', { name: 'Speed' }).click();
  await expect(page.getByTestId('frontier-price-table')).toContainText('tok/s');
  // Switch to Over time and verify rival releases, legend toggles and release table.
  await page.getByTestId('frontier-mode').getByRole('button', { name: 'Over time' }).click();
  const pondToggle = page.getByTestId('legend-lab-pondmind');
  await expect(pondToggle).toBeVisible();
  await expect(pondToggle).toHaveAttribute('aria-pressed', 'true');
  const pondMarkers = page.getByTestId('rival-marker-pondmind');
  expect(await pondMarkers.count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: /PondMind Text 1/ }).click();
  await expect(page.getByRole('tooltip')).toContainText('PondMind Text 1');
  await page.keyboard.press('Escape');
  await pondToggle.click();
  await expect(pondToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(pondMarkers).toHaveCount(0);
  await pondToggle.click();
  await expect(pondToggle).toHaveAttribute('aria-pressed', 'true');
  expect(await pondMarkers.count()).toBeGreaterThan(0);
  await page.getByTestId('frontier-area').getByRole('button', { name: 'Vision' }).click();
  expect(await pondMarkers.count()).toBeGreaterThan(1);
  await expect(page.getByTestId('frontier-releases')).toContainText('PondMind');
  expect(errors).toEqual([]);
});

test('Products: the Launch Table previews a launch, it goes on sale, and Contracts shows the licence', async ({ page }) => {
  const errors = watchErrors(page);
  await openFixture(page, 'market');
  await page.getByTestId('pause').click();
  await page.getByTestId('hub-market').click();
  await page.getByTestId('tab-market_products').click();
  await expect(page.getByRole('region', { name: 'On sale' })).toContainText('Chatterbox 2 API');
  const table = page.getByRole('region', { name: 'Launch Table' });
  // The Mini is not on sale yet: the preview shows what it would do, and Launch puts it on sale.
  await table.getByTestId('launch-price').getByRole('button', { name: /^Budget/ }).click();
  await expect(table.getByTestId('launch-preview')).toContainText('per M tokens');
  await table.getByTestId('launch-go').click();
  await expect(page.getByRole('region', { name: 'On sale' })).toContainText('Chatterbox 2 Mini API');
  // The API's model is already on sale, so the table says why it can't launch again.
  await table.getByTestId('launch-model').selectOption({ label: 'Chatterbox 2' });
  await expect(table).toContainText('already on sale');
  await expect(table.getByTestId('launch-go')).toBeDisabled();
  await expect(page.getByTestId('market-segments')).toBeVisible();
  await page.getByTestId('tab-market_contracts').click();
  await expect(page.getByTestId('contract-licence')).toContainText('Signed');
  expect(errors).toEqual([]);
});
