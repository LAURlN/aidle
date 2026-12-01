# Technical decisions (amendments to architecture-proposal.md)

The [architecture proposal](architecture-proposal.md) is **approved** with the amendments below. Where they conflict, this file wins. Newest decisions go at the bottom.

## D1. Numbers: native `number`, not break_eternity.js
- AIdle is anchored to real units (see `docs/design/direction.md` §2). C (log₁₀ of effective training FLOP) tops out around 30–35, cash around world-GDP scale (~1e14–1e20), and prestige currencies are small. Nothing in the planned design approaches 1e308.
- Plain doubles keep every formula readable (`a * b`, `Math.log10`), cut a whole class of agent mistakes (operators on Decimals) and make balance math trivial.
- Guards: `shared/num.ts` holds helpers (`safeLog10`, `clampFinite`, `sum`). Dev builds assert every resource and stat is finite after each tick. Saves store numbers as JSON numbers; `hydrate` replaces non-finite values with the default.
- If a future layer ever needs huge values (endless mode), it stores them explicitly in log space (`log10Value`). No global big-number type.
- Drop `engine/num` and the break_eternity dependency. Drop the architecture-test rule about it, and keep the rest.

## D2. Navigation is five fixed hubs
- Hubs: **Lab, Research, Market, Infra, World** (order fixed). Each panel registers into a hub and a subtab (`hub: 'lab', order: 20`), not a free nav group.
- Locked hubs render as dim silhouettes in their final slot with the unlock hint. Navigation never shifts.
- Meta (settings, stats, achievements, save, codex) lives behind HUD icons, not in the nav.

## D3. Breakpoints (from `docs/research/ui-ux.md` §14)
- `<600px`: mobile. HUD (3 pinned resources + "all" sheet), single pane, bottom nav with the 5 hubs, bottom sheets for details and decisions, safe-area insets, 44–48 px targets.
- `600–1023px`: compact. Icon rail + main pane; the inspector is a sheet.
- `≥1024px`: desktop. Labelled rail + main pane + inspector column.
- `≥1440px`: wide. The log sits under the inspector.
- Panels adapt with container queries, so both shells render the same components.

## D4. Decisions and events
- The **Decision Tray** shows up to 3 open decision cards. The governor enforces a minimum spacing between new decisions (tunable in `content/pacing.ts`, start at 180 s).
- When the tray is full, the oldest card auto-resolves to its default after its timeout, unless pinned.
- Decisions never fire offline. On return, at most one queued decision appears, plus one "While you were away" summary card.

## D5. Offline progress
- Full rate, base cap 8 h (the `offline.capSec` stat), extendable by upgrades to 24 h+. Chunked simulation as proposed.
- Nothing irreversible happens offline. Risk gauges don't advance toward fail states while offline.

## D6. Humor surfaces are first-class UI
- Two kit components: **Ticker** (one-line state-reactive news, toggleable, static under reduced motion) and **Feed** (a parody social timeline: avatar, handle, post, reactions). Both read from data-driven content (`content/feed/*.ts`, `content/news/*.ts`) with condition-based eligibility and `{var}` templating.

## D7. Visual style is not decided yet
- The owner picks a visual direction from the mockups in `docs/design/mockups/`. Until then, UI code uses a neutral placeholder theme. **All colors, fonts, radii, shadows and spacing are CSS custom properties in `ui/theme/tokens.css`**, with no hard-coded colors in components, so the chosen skin drops in without touching components.

## D8. CI
- PR CI: `check` + build + Playwright smoke on Chromium (desktop + Pixel 7 viewports). WebKit (iPhone) runs in the nightly/deploy workflow.
- The deploy workflow triggers on `main`. The local `master` branch was renamed to `main`.
