/**
 * Screenshots of the running game at fixed viewports and themes, for agents
 * (and humans) to look at the UI. Needs a server: `npm run dev` (port 5173)
 * or `npm run build && npm run preview` (port 4173, the default here).
 *
 *   node tools/shot.ts                                   # fresh game, desktop+mobile, light+dark
 *   node tools/shot.ts --fixture research --hub research
 *   node tools/shot.ts --url "?debug=1&fixture=decision" --viewport mobile --theme dark
 *   node tools/shot.ts --base http://localhost:5173/aidle/ --name lab --full
 *   node tools/shot.ts --fixture decision --viewport mobile --click tray-peek   # open a sheet first
 *
 * Viewports: desktop 1440×900, mobile 390×844 (the two the "done" check needs),
 * plus laptop 1280×800 and compact 820×1180 for the in-between breakpoints.
 * "both" means desktop + mobile; "all" means every viewport.
 *
 * Files land in `shots/` (git-ignored) as <name>-<viewport>-<theme>.png and the
 * paths are printed, so an agent can open them with its image viewer.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const VIEWPORTS = {
  desktop: { width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
  laptop: { width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1 },
  compact: { width: 820, height: 1180, isMobile: true, deviceScaleFactor: 2 },
} as const;
type ViewportName = keyof typeof VIEWPORTS;

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: 'http://localhost:4173/aidle/' },
    url: { type: 'string' },
    fixture: { type: 'string' },
    hub: { type: 'string' },
    /** data-testid to click before the shot (e.g. open-settings, tray-peek). */
    click: { type: 'string' },
    viewport: { type: 'string', default: 'both' },
    theme: { type: 'string', default: 'both' },
    name: { type: 'string' },
    full: { type: 'boolean', default: false },
    out: { type: 'string', default: 'shots' },
  },
});

const viewports: ViewportName[] =
  values.viewport === 'both' ? ['desktop', 'mobile'] : values.viewport === 'all' ? (Object.keys(VIEWPORTS) as ViewportName[]) : [values.viewport as ViewportName];
const themes = values.theme === 'both' ? ['light', 'dark'] : [values.theme ?? 'light'];
const query = values.url ?? (values.fixture ? `?debug=1&fixture=${values.fixture}` : '?debug=1&fixture=fresh');
const name = values.name ?? values.fixture ?? 'shot';
mkdirSync(values.out, { recursive: true });

const browser = await chromium.launch();
try {
  for (const vp of viewports) {
    for (const theme of themes) {
      const v = VIEWPORTS[vp];
      if (!v) throw new Error(`Unknown viewport ${vp} (use desktop, mobile or both)`);
      const page = await browser.newPage({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.isMobile, deviceScaleFactor: v.deviceScaleFactor });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const sep = query.includes('?') ? '&' : '?';
      await page.goto(`${values.base}${query}${sep}theme=${theme}`);
      await page.waitForSelector('main');
      if (values.hub) await page.getByTestId(`hub-${values.hub}`).click();
      if (values.click) await page.getByTestId(values.click).first().click();
      // Let fonts settle and one UI frame render.
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const file = join(values.out, `${name}-${vp}-${theme}.png`);
      await page.screenshot({ path: file, fullPage: values.full });
      console.log(file + (errors.length ? `  (page errors: ${errors.join(' | ')})` : ''));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
