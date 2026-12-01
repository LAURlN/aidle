---
name: playtest
description: Run AIdle locally, drive it with Playwright (TypeScript), use ?debug=1 and fixtures, and take and VIEW screenshots at 1440×900 and 390×844 in light and dark to judge the UI. Use after any UI change, before calling UI work done, or when asked to look at or play the game.
---

# Playtest AIdle

Looking at the game is part of "done" for any UI change (CLAUDE.md). Tests prove behaviour; only screenshots show cramped, overlapping or unreadable layouts.

## 1. Start a server (in the background)

Prefer the production build: it is what players get, and the PWA, base path and fonts behave as deployed.

```sh
npm run build && npm run preview      # http://localhost:4173/aidle/  (run in the background)
```

For fast iteration, `npm run dev` (http://localhost:5173/aidle/, hot reload) works too; pass `--base http://localhost:5173/aidle/` to the tools below. Wait until the URL answers (e.g. `curl -s -o /dev/null -w "%{http_code}" http://localhost:4173/aidle/` prints 200). Stop the server when you finish.

## 2. Pick a starting state: `?debug=1&fixture=<name>`

Fixtures (`src/ui/dev/fixtures.ts`) build a state by running real commands, and **a fixture session never writes to real storage**:

| fixture | state |
|---|---|
| `fresh` | new game: the opening verb, one teased row |
| `early` | a few minutes in: generators bought, income running |
| `research` | Research and World hubs open, cash, a model |
| `decision` | `research` plus an open decision card (the game auto-paused) |
| `late` | every unlock fired, lots of resources |
| `funding` | Market open, investors calling, a round taken, a year of burn (Finance chart, P&L, offer) |
| `hype` | `funding` plus Hype Debt: the round builder and an open promise |
| `crisis` | past the credit line after the grace: the urgent crisis card |
| `ended` | bankrupt: the ending report and "New game" |
| `infra` | 2017, Split live: a mixed fleet with idle racks, cards on order, three leases and one being built |
| `data` | mid-2023, Lab › Data: crawls in and on the way, four licences and book scans, Corpus Garden combos and a weed, a queued run's need |
| `talent` | 2017, Split live: papers read, two years of hiring history, a fading layoff, infra staff and the engineer access dial |

Add a fixture when you need a new state; build it from commands, never from stored JSON. `?debug=1` also shows the **Dev** button (time warp ×1–×1000, skip time, give resources, unlock all, fire an event, stat explainer). `?theme=light|dark` forces a theme without saving it.

## 3. Take screenshots, then LOOK at them

```sh
node tools/shot.ts --fixture early                       # desktop 1440×900 + mobile 390×844, light + dark
node tools/shot.ts --fixture research --hub research     # open a hub first
node tools/shot.ts --fixture decision --viewport mobile --click tray-peek   # open a sheet first
node tools/shot.ts --fixture late --viewport all --theme light             # + laptop 1280×800, compact 820×1180
node tools/shot.ts --fixture early --full                # full page instead of the viewport
```

It prints the PNG paths (in `shots/`, git-ignored) and any page errors. **Open every PNG with the Read tool and look.** Headless browsers can't lay out below about 492 px on their own, so always use this tool (Playwright viewports) for 390 px shots.

Judge each shot against this list, and fix before you report done:
- Nothing overlaps, clips or wraps badly (HUD rows, buttons, tab labels, long numbers).
- Text is readable in **both** themes; secondary text is not too faint.
- Touch targets look ≥44 px on mobile; the main action is easy to reach.
- The nav never shifts; locked hubs are dim silhouettes with a hint.
- Numbers use tabular figures and don't jump in width.
- Empty states say something useful; placeholders are labelled as such.

## 4. Drive the game (TypeScript + Playwright)

For flows, write a throwaway script outside `src/` (e.g. in your scratchpad) and run it with `node script.ts`; Node runs TypeScript directly:

```ts
import { chromium, devices } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ ...devices['Pixel 7'] }); // or { viewport: { width: 1440, height: 900 } }
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto('http://localhost:4173/aidle/?debug=1&fixture=fresh&theme=dark');
for (let i = 0; i < 20; i++) await page.getByTestId('action-run_experiment').click();
await page.getByTestId('row-grad_student').getByRole('button', { name: /^Buy/ }).click();
await page.getByTestId('stat-insight.rate').getByRole('button').click(); // opens the "why" tooltip
await page.screenshot({ path: 'shots/after-buying.png' });
await browser.close();
```

Useful test ids: `action-<actionId>`, `row-<buyableId>`, `stat-<statId>`, `hud-<resourceId>`, `hub-<hubId>`, `tab-<panelId>`, `pause`, `open-settings`, `tray-peek`, `decision-card`, `toast`, `teaser`, `feed-post`, `export-copy`, `export-text`, `import-text`, `import-confirm`. Prefer roles and visible text where they are stable.

Time: the game runs only while the page is visible and unpaused. Use the Dev panel's skip buttons or time warp rather than long `waitForTimeout`s.

## 5. Lock it in

When a flow matters, add it to `tests/e2e/smoke.spec.ts` (it runs on desktop, Pixel 7 and, in deploy, iPhone/WebKit). Don't commit screenshots; `toHaveScreenshot` baselines would live in Linux CI only.
