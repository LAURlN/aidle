# AIdle: UI/UX Research

> Deliverables: §13 Rulebook · §14 Screen architecture · §15 AI-lab visual-feedback idea bank.
> Sources are listed at the end as [n]. *(judgment)* marks my own recommendation rather than a sourced fact.

## 0. TL;DR

- **One information architecture, two layouts.** Use 5 fixed hubs. Desktop gets a rail, a main pane and an inspector. Mobile gets a 5-tab bottom bar and bottom sheets. Hubs never move; their content unlocks over time.
- **Every system uses the same template:** hero visualization, then primary actions, then a list, with details on demand.
- **The HUD shows primary resources only, as value + net rate.** Each number has one canonical home.
- **Real units** (FLOP/s, MW, tokens), with notation settings.
- **Touch first.** Nothing critical lives only in a hover tooltip.
- **Notification ladder:** badge → log → toast → modal. Returning players get one "While you were away" card.
- **Juice means something:** animate the object that changed.
- **Wall-clock deltas, not tick counting.** Hidden tabs throttle timers and stop rAF [5].
- **Export/import saves, and push PWA install,** because iOS Safari deletes non-installed sites' storage after 7 days without interaction [16].

---

## 1. Layout patterns in reference games

| Game | Pattern | Works because | Breaks when | Take for AIdle |
|---|---|---|---|---|
| **Cookie Clicker** | 3 columns: big counter, animated building rows, store. One buy/sell + 1/10/100/all toggle in the store header [7]. Ticker on top [20]. | Store and counter always visible; the middle column turns purchases into a growing picture. | Portrait phones; the middle column becomes decoration. | The "visual of what you bought" (racks filling); one global quantity toggle. |
| **Antimatter Dimensions** (Modern UI) | Tabs and subtabs: side nav on desktop, bottom nav on mobile. Tabs can be hidden; Options is searchable; there's a Multiplier Breakdown subtab [3]. | Scales to dozens of screens; veterans can prune; the breakdown answers "why is this number this?" | Tab sprawl for newcomers; two UIs (Classic and Modern) to maintain. | Hub + subtab; "why" breakdown; searchable settings; hideable tabs. |
| **Universal Paperclips** | Single column that starts with one button. Panels appear as research completes, and stages swap the UI wholesale. The counter and milestone console are always visible [2]. | The reveal *is* the story. | Desktop-only; late game turns into a wall of panels. | Start with one verb; persistent console; UI swaps at eras. |
| **Melvor Idle** | Persistent skill sidebar, the same UI on mobile [9]. | Familiar, scales to 20+ entries. | Nav shows no state; a mod exists just to show current activity next to each skill [9]; reviewers call it "convoluted" [9]. | **Nav items carry live state** (badges, progress). |
| **Kittens Game** | Resource column, tabbed centre, log column. | All rates visible. | Mobile: tiny cluttered text, numbers jittering across line wraps, an event window that hides on scroll, "UI an afterthought" [8]. | Tabular numerals; a collapsible log; never port desktop columns to a phone. |
| **Evolve** | Tabs and lists only [10]. | Queues make it truly idle. | Mid-game the resource list scrolls and research no longer fits a screen; "unpleasant" on phones [10]. | Plan for mid-game density: collapse mastered systems. |
| **Mobile idles** (AdVenture Capitalist, Egg Inc) | Portrait: status on top, scene in the middle, action in the thumb zone, 3–5 tab bottom nav [11]. | One-handed, glanceable. Egg Inc's "thousands of chickens" make progress visible [24]. | Outside the scene it's all "lists, bars and numbers" [24]. | Put the art budget into a hero scene (datacenter, loss curve). |
| **Game Dev Tycoon** | A persistent office view, a non-interrupting message sidebar [12]. Built because touch tablets broke the menu-only design [12]. | The office is both status and reward. | Heavy modal pickers. | A growing lab vignette; messages that don't interrupt. |

**Form-factor rules:**
- **Desktop:** 2–3 panes, with persistent inspector and log.
- **Phone:** one pane plus sheets. Status at the top, actions at the bottom [11].
- **Tablet or landscape:** a rail plus one pane, with the inspector as a slide-over.

---

## 2. Information hierarchy

- **Always visible (HUD):** at most 5 resources on desktop and 3 pinned on mobile, as `[icon] 12.4M +3.1K/s ▲`. Add the era/date, one goal chip and the alert bell. The prestige button appears only when available.
- **In context:** the current hub's hero, actions and list. Costs show the **shortfall** ("need 2.1 MW more") instead of repeating the balance.
- **On demand:** a multiplier/sources breakdown, history charts, codex, stats, the full log.
- **Anti-redundancy:**
  - One canonical spot per number. To draw attention, pulse the HUD item; don't duplicate it.
  - A rate *or* an ETA per row, not both.
  - The row says *what*, the inspector says *why*, the log says *when*.
  - Automated systems collapse to a one-line summary card with a sparkline *(judgment; cf. hideable tabs in AD [3])*.
- **Complaints to design against:**
  - Not seeing your balance while reading an unaffordable cost [21].
  - Not knowing what comes next [1].
  - The main action being the smallest button [1].
  - Critical elements buried because the layout grouped by data type [1].

---

## 3. Number formatting

- **Options** [3][4][22]:
  - **Suffixes** (K M B T Qa…): most readable up to about 1e33.
  - **Letters** (aa, ab…): common on mobile [4], opaque to new players.
  - **Scientific:** the deep-incremental standard [22].
  - **Engineering:** exponent in multiples of 3, keeping 1–3-digit mantissas. Some players prefer it [22].
  - **Mixed:** AD's default [3].
- **AIdle defaults** *(judgment)*:
  - **Mixed:** separators up to 999,999, then K–T, then `1.23e45`.
  - **Units mode for physical quantities:** FLOP and FLOP/s with SI prefixes up to R (1e27) and Q (1e30); W, kW, MW, GW, TW; tokens; parameters. Beyond Q, fall back to scientific, which suits a "beyond named scale" late game. Real units teach scale and make milestones legible ("first 1e24-FLOP run").
  - **Settings:** notation, significant digits (2–5), `e45` vs `×10⁴⁵`, and a locale separator via `Intl.NumberFormat`.
- **Hygiene:**
  - 3–4 significant digits with a normalized mantissa. Idle Capitalist shipped `10*10^25` [4].
  - Show `<0.01`, not `0.00012`.
  - Rates switch between /s, /min and /h automatically so the mantissa stays ≥1.
  - Mark negatives with a sign *and* an arrow, not colour alone.
  - Durations as `2h 13m`.
- **Rendering:**
  - `font-variant-numeric: tabular-nums` on every changing number, right-aligned [13].
  - Some hosted font subsets strip `tnum` [13], so self-host the font and verify it.
  - Give number containers a `min-width` so they never re-wrap, which caused the Kittens jitter [8].
- **Big-number library:** decide early. If everything stays below 1e308, plain doubles are fastest. Otherwise use break_infinity.js or break_eternity.js, at a CPU and code-complexity cost *(judgment)*.

---

## 4. Progressive disclosure and onboarding

- **Start with one verb:**
  - Paperclips: "Make Paperclip" [2]. A Dark Room: "light fire". Its devs: the constraint "removed the noise… the player received clarity too" [23].
  - AIdle: **[Train] plus a tiny loss curve**, then data, then GPUs.
  - Make sure something visibly moves within 3 seconds. A sparse start can read as broken ("thought the game was malfunctioning" [23]).
- **New systems:**
  - Each one arrives with a skippable "system online" card: what it is, why it matters, one first goal.
  - Its nav badge pulses until the player visits.
- **Tease the next 1–3 unlocks** as silhouettes with their conditions. Players ask for "upgrades in advance" [1], and pure threshold surprises feel aimless [1]. Never show the whole tree up front.
- **Inside each system, too:** training is one button at first, then gains a data-mix slider, then hyperparameters, then parallel runs.
- **The goal chip is the tutorial.** No modal chains or arrow overlays.
- **The codex lists only unlocked concepts.** AD merged its help pages into one Info tab [3].
- **Automation removes UI:** offer to collapse manual controls and hide tabs [3].
- **Era transitions may swap the UI** the way Paperclips' stages do [2]. Use this only for 3–4 big moments.

---

## 5. Interaction

**Tooltips on touch:**
- A tap commits an action. Hover tooltips on iOS WebKit forced players to double-tap [14]. **No information may live only in a tooltip** [14].
- **Desktop:** hover after about 300 ms, also triggered by focus. Gate hover styling behind `@media (hover:hover) and (pointer:fine)` [14].
- **Touch:** tapping the row body opens the inspector sheet; tapping the button buys. Long-press is an optional accelerator only, since it's undiscoverable and clashes with OS gestures [14].
- **Desktop inspector:** clicking a row pins the same component in the right column.

**Buy quantity:**
- One segmented toggle per list: ×1 / ×10 / ×100 / Max / Next milestone. Per-row buy buttons waste space [1].
- The button shows the cost and count for the chosen quantity: "Max (×37) $4.1M".
- **Buy Max reports what it bought.** Players complain about silent Buy Max and about it overshooting into negatives [21].
- Ctrl and Shift modifiers per Cookie Clicker [7], listed in the tooltip.
- **Hold to repeat, with acceleration.** Never make progress depend on rapid clicking; players cite RSI [21].
- **QoL unlocks survive prestige** [21].

**Affordability (each state needs a non-colour cue):**
| State | Treatment |
|---|---|
| Affordable | Accent outline + "ready" glyph |
| Almost | Button fills left→right with % owned + ETA |
| Unaffordable | Muted, but text still ≥4.5:1; missing resource's icon + "need X" |
| Locked | Hidden, or a silhouette with its condition (next 1–3 only) |
| Maxed | ✓ and a compact row |

- Bitburner players objected when buyability stopped being colour-coded [15]. Signal it, but never with colour only.

**Confirmations:**
- Use them only for irreversible or large actions: prestige, hard reset, selling infrastructure, spending more than about 25% of a scarce currency *(judgment)*.
- Everything else gets an **undo toast**.
- Prestige confirmations show **lose / keep / gain** side by side.
- Hard reset requires typing to confirm.
- Each confirmation type can be turned off.

**Keyboard (desktop):**
- `1–5` switch hubs, `Q/E` switch subtabs, `↑/↓` move between rows, `B`/`Enter` buy, `M` toggles max, `Space` launches a run, `?` opens the shortcut sheet, `Esc` closes.
- Ignore shortcuts while an input has focus.
- Number-key shop switching must scroll the selection into view [21].

**Sliders** (e.g., splitting compute between training and serving, the core verb in Lab Tycoon [18]): thumbs ≥44 px, a numeric field, steppers and presets.

---

## 6. Notifications

1. **Nav badge:** something new or actionable in that hub. Clears on visit.
2. **Log:** everything, timestamped and filterable by category. Keep at most about 200 entries in memory. This is Paperclips' console [2] and GDT's message sidebar [12].
3. **Toast:** notable or actionable events only.
   - 4–6 s, at most 3 on screen.
   - Coalesce duplicates ("3 achievements"); rate-limit to about 1 per 2 s, with overflow going to the log.
   - Tapping a toast opens its source.
4. **Modal:** eras, story choices, prestige results. Fewer than 1 per 10 minutes.
5. **News ticker (ambient):** state-reactive flavour, as in Cookie Clicker and AD. Can be turned off (AD allows it [20]). Static under reduced motion. Good for rival gossip.

**Rules:**
- Returning players get one **"While you were away" card** (time, gains, key events), not a burst of toasts [17].
- Notification toggles per category.
- **Placement:** top-right on desktop, top-centre below the HUD on mobile. Never over the nav or under the thumb; feedback goes above or beside the touch point [11].
- `aria-live="polite"` only for toasts and log entries, never for ticking counters.

---

## 7. Visualizing growth and juice

**Charts:**
- **Log y-axis by default** for growth, with a toggle. On a linear axis exponential data is just a hockey stick.
- **Factorio-style** [19]:
  - Time-window tabs (5 s → 10 h).
  - A table of averaged values beside the spiky graph.
  - Tap legend icons to filter series; a hover crosshair.
  - Players asked for smoothing because one dominant series flattens the rest [19]: add a W&B-style smoothing slider and per-series normalization.
- **Sparklines** of 60–120 points, no axes, in resource popovers and summary cards.
- **History storage:** downsampled ring buffers (1 s × 10 min, 1 min × 24 h, 1 h × 30 days) keep memory bounded *(judgment)*.

**Counters:**
- Refresh the text at about 10 Hz. Numbers changing at 60 Hz are unreadable and waste writes.
- Tween only discrete jumps (300–600 ms). An animation never delays the true value.
- "+X" floaters spawn at their source (the rack that produced them), are pooled, are capped at about 20, and are off under reduced motion.

**Juice:**
- "Juice it or Lose it" layered tweens, particles, shake and sound onto unchanged rules [25]. But "bad juice is just noise"; good juice reinforces what's already happening. Studies find juice shifts how the game is perceived more than how it's played [25].
- **Animate the changed object:** a slot lights up, a leaderboard row slides, a tree edge glows. Shake almost never.
- **Egg Inc lesson:** a visual that scales with the economy makes upgrades concrete [24]. That needs **semantic zoom** (GPU → rack → hall → campus → planet) to survive 30 orders of magnitude.

**Performance-safe juice:**
- Animate only `transform` and `opacity`. No animated `box-shadow` or `filter`.
- One shared canvas overlay for particles, pooled and capped, paused while hidden.
- A **Visual effects: Full / Reduced / Minimal** setting, separate from OS reduced motion (for battery life and low-end phones).
- Sound is optional: quiet ticks and milestone stingers. Audible audio exempts a tab from intensive timer throttling, but silent tracks don't count [5]. Don't exploit it.

---

## 8. Accessibility

- **Colour:**
  - Okabe-Ito for series and resource identities: #0072B2, #E69F00, #009E73, #CC79A7, #56B4E9, #D55E00, #F0E442 [26].
  - Always pair colour with icons, shapes, direct labels or line dashes [26].
  - Never red versus green alone; add arrows and signs.
- **Contrast:**
  - AA: 4.5:1 for text; 3:1 for large text and component boundaries.
  - The terminal-aesthetic trap is dim green or grey on black, so audit every secondary text token.
  - Themes: dark (default), light, high-contrast.
- **Motion:**
  - Honour `prefers-reduced-motion` in CSS *and* JS (`matchMedia` plus a change listener), with an in-game override [27].
  - Reduce rather than remove: replace movement with fades or instant changes [27].
  - Kill parallax, zooms, spins and the ticker scroll.
  - At most 3 flashes per second (WCAG 2.3.1) [27]; brownout and alarm effects need a static alternative.
- **Text:**
  - `rem` sizing that works at 200% zoom, plus a UI scale setting (85–150%).
  - At least 14 px body text on mobile; inputs at least 16 px (prevents iOS focus zoom).
  - Monospace only for numbers and logs; no all-caps paragraphs.
- **Assistive technology:**
  - Real `<button>`s, labelled icons, a visible focus ring.
  - Render only the active view.
  - Every canvas visual needs its number next to it in text. A Dark Room's plain text happened to suit blind players [23]; don't bury state in pixels.
- **Motor:**
  - Hold-to-repeat and auto-click upgrades [21].
  - Mini-games are skippable or automatable, with no reflex gates.
- **Orientation:** no orientation lock (WCAG 1.3.4).

---

## 9. Responsive design

| Width | Layout *(judgment; aligned with Material compact/medium/expanded)* |
|---|---|
| <600 | HUD strip, single pane, 5-tab bottom bar, sheets |
| 600–1023 | Icon rail, single pane, inspector slide-over |
| 1024–1439 | Labelled rail, main pane, inspector column (log as a tab) |
| ≥1440 | Inspector and log both visible; main pane capped at about 960 px |

- **Targets:**
  - WCAG 2.5.8 sets a floor of 24×24 CSS px. Apple recommends 44 pt and Material 48 dp. **Build at 44–48 px**; a smaller icon plus padding counts [28].
  - Use container queries for components.
- **Thumb zone:**
  - Primary actions in the bottom third; the top third holds status only [11].
  - Keep destructive actions out of easy reach [11].
  - In landscape, reach moves to the side edges [11].
- **Safe areas:**
  - `viewport-fit=cover`, which `env(safe-area-inset-*)` requires [29]. Apply the insets to the HUD and bottom nav.
  - The iPhone home indicator takes about 34 pt; buttons under it get swiped, not tapped [11].
  - Use `100dvh`, not `100vh` [29].
- **Mobile hygiene** *(judgment)*:
  - `touch-action: manipulation` on buttons.
  - `overscroll-behavior: contain` on scroll panes (no accidental pull-to-refresh).
  - Custom pressed states instead of the tap highlight.
  - `user-select: none` only on rapid-tap controls.
- **Orientation:** portrait-first on phones (idle and management games default to it [11]). Landscape gets the rail layout.
- **PWA:**
  - Manifest: name, short_name, 192/512 and maskable icons, `display: standalone`, and a **relative `start_url`/`scope`** for the GitHub Pages `/repo/` path [29].
  - iOS apple-touch-icon and meta tags [29].
  - Versioned service worker for an offline shell. When an update is waiting, show "Update ready, reload" and never swap versions mid-session.
  - Offer install from Settings and the save screen, framed as "protect your save" (§11).
- **Haptics:** `navigator.vibrate` works on Android only. Optional, off by default *(judgment)*.

---

## 10. Performance for long-running tabs

**Browser facts** [5]:
- Hidden pages: timers run once per second.
- After more than 5 minutes hidden, with a chain of 5 or more, 30+ s of silence and no WebRTC: chained timers run **once per minute** (Chrome 88+).
- **rAF does not run while hidden.**
- Chrome may also freeze long-hidden tabs entirely [6].
- Therefore: never count ticks; always integrate wall-clock deltas [6][17].

**Architecture** *(judgment, consistent with [5][17][30])*:
- **Simulation is separate from rendering.**
  - The sim steps on `performance.now()` deltas every 50–100 ms, using closed-form `rate × dt` where possible.
  - Rendering runs on rAF, and only while visible.
- **Catch-up, on load and when the tab becomes visible:**
  - `dt = now − lastTick`, clamped at ≥0 so a clock rollback can't go negative.
  - Advance with **the same `simulate(dt)` path**, in adaptive large steps for coupled events (caps, run completions).
  - A separate offline code path duplicates logic and misses edge cases like achievements firing mid-catch-up [17].
  - For more than about 1 s of work, show "Simulating 6h 12m…".
- **Offline cap:** a design choice, usually 8–24 h (Melvor: 24 h [17]). Show it in the UI.
- **DOM:**
  - Render only the active view and cache element references.
  - Write `textContent` only when the formatted string changes.
  - Batch writes in one rAF and never interleave layout reads with writes. In one token-streaming case, a rAF buffer cut rendering CPU by about 90% [30].
  - `contain: content` on panels, `content-visibility: auto` on long lists, virtualize lists longer than about 200 rows.
- **Frameworks:** prefer fine-grained signals (Solid, Svelte, Preact Signals), or commit state at a 10 Hz UI clock. Avoid whole-tree renders per tick.
- **Rendering tech:**
  - DOM for text and controls.
  - SVG for static charts and icons.
  - **Canvas 2D** for live charts, rack grids, particles and token streams, redrawn at 1–4 Hz.
  - WebGL is unlikely to be needed.
- **Saving:**
  - Every 30–60 s, plus on `visibilitychange → hidden` and on `pagehide`. `beforeunload` is unreliable on mobile.
  - Compress with lz-string.
- **QA:**
  - A 24 h soak test watching heap growth (logs, listeners, chart arrays) and frame time on a mid-range Android phone.
  - A **low-power setting**: 30 fps, no particles, 1 Hz charts.

---

## 11. Save, export, import and settings

- **Status:** "Saved 12 s ago" plus a manual Save button.
- **Export** to clipboard *and* a downloaded `.txt`, with a visible "Copied!". Players report export buttons that silently fail [21].
- **Import** from paste or file:
  - Validate first.
  - Then preview (version, date, era, playtime).
  - Then **auto-back up the current save**, with an undo.
- **Format:**
  - Versioned JSON → compressed → base64, documented. Players resent saves that look "needlessly obfuscated" [21].
  - Migrations; never break old saves.
- **Storage risk:**
  - WebKit deletes all script-writable storage (localStorage and IndexedDB) after 7 days of Safari use without user interaction. **Home Screen web apps are exempt** [16].
  - `navigator.storage.persist()` is best-effort only [16].
  - On non-installed iOS Safari, show a gentle weekly "back up your save" reminder and an "Install to protect your save" button.
  - Some players' browsers wipe storage on every reboot [21].
- **Cloud saves:** GitHub Pages has no backend. Later options: a Drive or Dropbox file picker, or a tiny serverless sync code *(judgment)*.
- **Extras:** a backup slot; hard reset behind a typed confirmation.

**Settings checklist** (searchable, as in AD [3]):
- **Display:** notation, significant digits, units mode, theme, UI scale, effects level, motion override, ticker, show completed/hidden items, default chart scale.
- **Gameplay:** offline progress (cap shown), default buy quantity, per-type confirmations, autosave interval, hold-repeat speed.
- **Notifications:** per-category toasts, achievement popups, volume (master, UI, music), haptics.
- **Controls:** hotkey list (rebinding is nice-to-have).
- **Data:** save, export, import, backups, install, persistent-storage status, hard reset.
- **Info:** version, changelog with a "what's new" badge, stats, achievements, credits.

---

## 12. Aesthetic direction

**References:**
- **Bitburner:**
  - A terminal world: lime on black, user themes via the `theme` command [15].
  - Players praised its "bare-bones" focus and complained when it drifted toward a cluttered "janky browser game" [15].
  - **Lesson: a terminal skin must stay sparse.**
- **Uplink, Hacknet, DEFCON:** monochrome terminal and vector fiction. DEFCON's glowing map is a model for a rivals/policy map.
- **Zachtronics:** diegetic documentation, from a printable manual to a 90s zine [31]. → Make AIdle's codex an in-world internal wiki or preprint.
- **Universal Paperclips:** plain HTML whose UI changes with the story [2].
- **Real ML tooling** (the most on-theme and instantly legible to the audience) *(judgment)*:
  - TensorBoard and W&B run charts, with their smoothing sliders.
  - `nvidia-smi` and Grafana utilization, temperature and power panels.
  - Arena Elo leaderboards.
  - Epoch-style log-scale compute-over-time scatters.
  - Jupyter notebooks.
- **Niche competitors** [18]:
  - *AI Lab Tycoon: Misaligned*: a "control-room dashboard"; its misalignment ending has the UI "taken over element by element".
  - *Scale the Lab*: garage to Dyson sphere.
  - *AI Lab*: compute clicker with a safety multiplier.
  - *Lab Tycoon*: a training/serving slider.
  - **Differentiate** with real-unit scale, era-evolving skins, model outputs that visibly improve, and datacenter semantic zoom.

**Visual system** *(judgment)*:
- **"Ops dashboard, not hacker movie":**
  - Base #0B0F14; surfaces #121821 and #18202B; text #E6EDF3.
  - Secondary text ≥4.5:1; hairline borders.
  - One Okabe-Ito accent per resource; amber and vermillion reserved for state.
- **Type:** Inter or IBM Plex Sans for the UI; JetBrains Mono or IBM Plex Mono for numbers and logs. Self-host both and verify `tnum`.
- **Era skins change tokens, never the layout:**
  1. ~2012: grad-student terminal / notebook.
  2. ~2017: startup SaaS.
  3. ~2023: hyperscaler ops centre.
  4. Late game: post-human glyphs and a UI that subtly rewrites itself.
  - A "classic" skin toggle, since AD supports multiple UIs and themes [3].
- **Icons:** one stroke-icon set. Each resource's glyph appears everywhere it's used, including inside costs.

---

## 13. Deliverable 1: Do / Don't rulebook

**Layout**
- ✅ 5 fixed hubs; unlock *inside* them; nav never shifts.
- ✅ One screen template: hero, actions, list, details on demand.
- ✅ HUD of at most 5 (desktop) or 3 (mobile) resources, value + net rate; player-pinnable.
- ✅ Nav items show live state.
- ❌ No number in two places.
- ❌ No desktop columns on phones.
- ❌ Never bury the main action. It's the biggest control and sits in the thumb zone [1][11].

**Numbers**
- ✅ Tabular numerals, 3–4 significant digits, right-aligned.
- ✅ Auto-picked rate units; real units; notation settings.
- ✅ ETA and shortfall on unaffordable items.
- ❌ No unnormalized mantissas [4], no 60 Hz churn, no `0.000123`.

**Disclosure**
- ✅ One opening verb; one skippable card per new system; tease the next 1–3 unlocks [1].
- ✅ Collapse or hide automated systems [3].
- ❌ No modal tutorial chains, no arrow overlays, no full tree on day one.

**Interaction**
- ✅ The row opens the inspector; the button acts. Hover is enhancement only [14].
- ✅ One quantity toggle per list; Buy Max reports what it bought [21].
- ✅ Hold-to-repeat; hotkeys shown in tooltips.
- ✅ Undo for cheap actions; confirm irreversible ones with lose/keep/gain.
- ❌ Nothing only in tooltips, nothing long-press-only, no click-spam progression [21].
- ❌ No QoL lost on prestige [21].

**Notifications**
- ✅ Badge → log → toast (≤3, coalesced, rate-limited) → rare modal.
- ✅ One "While you were away" card [17].
- ✅ Ticker toggleable and static under reduced motion [20].
- ❌ No toasts under the thumb or over the nav [11]; no live regions on counters.

**Visuals**
- ✅ Animate the changed object; semantic zoom.
- ✅ Log-scale charts with windows, filters and smoothing [19].
- ✅ Transform and opacity only; a pooled canvas; an effects-level setting.
- ❌ No juice for its own sake [25], no routine screen shake, no more than 3 flashes per second [27].

**Accessibility**
- ✅ Okabe-Ito plus shapes and labels [26]; AA contrast in every theme.
- ✅ Reduced motion in CSS and JS, with an override [27].
- ✅ rem sizing and a UI scale setting.
- ❌ No colour-only states, no dim-on-black body text, no orientation lock.

**Tech**
- ✅ 44–48 px targets [28]; safe-area insets and dvh [29].
- ✅ PWA with a relative scope [29].
- ✅ Wall-clock deltas and one `simulate(dt)` path [5][17].
- ✅ Batched, change-only DOM writes [30].
- ❌ No tick counting, no trusting `setInterval` in hidden tabs, no per-tick tree re-renders.

**Saves**
- ✅ Autosave and save on `pagehide`.
- ✅ Export with feedback; import with preview and auto-backup.
- ✅ A documented, versioned format.
- ✅ iOS backup nudge and install path [16].
- ❌ No obfuscation [21], no breaking migrations.

---

## 14. Deliverable 2: Recommended screen architecture

### 14.1 Hubs (shared across form factors)

| Slot | Hub | Subtabs (unlock progressively) | Hero viz |
|---|---|---|---|
| 1 | **LAB** | Training · Models · Safety/Evals | Live loss curve + run progress |
| 2 | **RESEARCH** | Tree · Papers · Talent | Research graph / frontier strip |
| 3 | **MARKET** | Products · Rivals/Leaderboard | Revenue line + leaderboard |
| 4 | **INFRA** | Compute/Chips · Energy · Datacenters | Datacenter floor (semantic zoom) + power meter |
| 5 | **WORLD** | Policy · Opinion · Events | World map / hemicycle |

- **Mini-games** launch from their owning subtab (chip floor-planning in Infra, red-teaming in Safety).
- **Prestige ("New Paradigm")** appears as a HUD button only when available; its tree opens in a sheet.
- **Meta** (settings, stats, achievements, save, codex) lives behind the HUD's ⚙ and 📖 icons, not in the nav.
- **Locked hubs** show as dim silhouettes with their unlock condition, in their final slot.

### 14.2 Desktop (≥1024 px)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ 2019 Q3 │ $12.4M +3.1K/s │ ▣ 3.20 PFLOP/s ▲ │ ⚡ 4.2/5.0 MW ▮▮▮▮▯ │ ◎ 812 RP +2/s │ ⚑ Next: 1e21-FLOP run │ 🔔3 📖 ⚙ │
├──────────┬──────────────────────────────────────────────────┬─────────────────┤
│ ● LAB    │ Training · Models · Evals            [×1 ×10 Max]│ INSPECTOR       │
│   run 63%│ ┌── HERO: log-log loss curve, dashed scaling-law ┐│ H100 cluster    │
│ RESEARCH │ │ prediction, checkpoint pips, ETA 4m            ││ effect · cost   │
│   • new  │ └────────────────────────────────────────────────┘│ why (waterfall) │
│ MARKET   │ [▶ Launch run]  [Data mix ▾]                       │ hotkey B        │
│ INFRA    │ ── list ────────────────────────────────────────── │─────────────────│
│   ⚡ 84%  │ GPU cluster  ×12  +0.8 PF/s  [$4.1M ▓▓▓░ 1m]      │ LOG [filters]   │
│ WORLD ?  │ Data pipeline ×3  +2 tok/s   [$0.9M ✓]            │ 14:02 SOTA lost │
│ ★ New    │ …                                                  │ 13:58 Paper ✓   │
│ Paradigm │                                                    │                 │
├──────────┴──────────────────────────────────────────────────┴─────────────────┤
│ ▸ NEWS: Rival "Helix" claims 71.2 on MathBench; critics unimpressed… (toggle)  │
└───────────────────────────────────────────────────────────────────────────────┘
```

- **Rail:** labels plus live mini-state. Icons only at 600–1023 px.
- **Main pane:** at most about 960 px wide. The hero takes 30–40% of the pane's height and is collapsible per hub (the choice is remembered).
- **Inspector:**
  - With a row selected: its details, the same component as the mobile sheet.
  - With nothing selected: hub context (breakdown, goals).
  - Log: below it at ≥1440 px, as a tab at 1024–1439 px.
- **Ticker:** optional, one line, at the bottom.

### 14.3 Mobile portrait (<600 px)

```
┌──────────────────────────────┐
│░ safe-area-top ░░░░░░░░░░░░░░│
│ $12.4M   ▣3.2P/s   ⚡84%   ▾ │ ← 3 pinned resources; ▾ = all-resources sheet
│ +3.1K/s  ▲        4.2/5MW 🔔⚙│ ← rates
├──────────────────────────────┤
│ ⚑ Next: 1e21-FLOP run    ›   │ ← goal chip (prestige chip when ready)
│ [Training][Models][Evals]    │ ← segmented subtabs, swipeable
│ ┌─ HERO (≈160px, collapsible)┐│
│ │ loss sparkline · 63% · 4m  ││ ← tap → full-screen chart
│ └────────────────────────────┘│
│ [▶ Launch run]               │
│ GPU cluster ×12  [$4.1M ▓▓░] │ ← row → bottom sheet; button → buy (hold = repeat)
│ Data pipe   ×3   [$0.9M ✓ ]  │
│                  (×1|×10|Max)│ ← floating qty pill in thumb zone
├──────────────────────────────┤
│ LAB  RSRCH  MARKET INFRA WRLD│ ← fixed tabs, badges + progress rings
│░ safe-area-bottom ░░░░░░░░░░░│
└──────────────────────────────┘
```

- **Inspector sheet:**
  - Opens at half height, drags to full, swipes down to dismiss.
  - Includes the buy controls, so a decision never needs another screen.
  - The HUD stays visible above it, which fixes "can't see my balance" [21].
- **Log:** a full-height sheet behind 🔔, with filter chips.
- **Landscape phones and tablets:** the rail layout. No orientation lock.

### 14.4 Per-system template

1. **Hero:** one visualization answering "how is this system doing right now?", in a compact form (sparkline plus key number) and a full form.
2. **Primary actions:** at most 2.
3. **List:** the shared row component (icon, name, count, effect delta, cost/ETA button).
4. **Inspector:** breakdown, history, codex link.
5. **Automation footer:** autobuyer toggles. After that the system can collapse to a summary card.

---

## 15. Deliverable 3: AI-lab visual feedback idea bank

**Training (LAB)**
- **Live loss curve (log-log)** drawn as the run progresses:
  - A **dashed scaling-law prediction**; beating it flashes "+efficiency".
  - **Loss spikes** become events: "roll back to checkpoint?"
  - A smoothing slider.
- **Sample-output panel (token stream):**
  - Checkpoint generations type out in mono, improving from gibberish to grammatical, then fluent, witty, and finally unsettling.
  - Pre-written tiers plus templating: cheap, with a big thematic payoff. Instant under reduced motion.
- **Checkpoint pips** on the run bar that pop out eval-score chips.
- **`nvidia-smi`-style utilization bars.** Idle GPUs show grey, so the gap itself sells the next upgrade.
- **Launching a run lights up the cluster in Infra** (cross-hub feedback). The finished model card slides in, "printed".
- **Architecture glyph** that grows deeper and wider each generation; mixture-of-experts appears as a branching diagram.

**Compute and chips (INFRA)**
- **Datacenter semantic zoom:**
  - Levels: card → 8-GPU server → rack → row → hall → campus → region map → orbital.
  - Each purchase fills a slot with a light-up; slot glow tracks utilization.
  - A full level zooms out one step and fires a "new scale" toast.
- **Chip generations** as ever-denser die-shot icons.
- **Interconnect lines** pulse during runs; bandwidth bottlenecks turn amber and dashed.
- **Thermal overlay** toggle: racks tint toward amber near the cooling limit.
- **Supply-chain lane:** fab → ship → install, with ETAs. Export controls block lanes visibly.

**Energy (INFRA)**
- **Power meter** with a capacity line and amber and red bands.
  - Near the cap, the border pulses (no flashing).
  - A brownout dims the cluster glow, with an explicit "throttled −18%" label.
- **Energy-mix stacked bar** (grid, gas, solar, nuclear, fusion) plus a PUE readout. New plants appear on the region map with transmission lines.
- **Utility interconnect queue:** a line of icons with your position in it.

**Research**
- **Research graph:**
  - Desktop: a pan/zoom DAG.
  - Mobile: a tiered list with dependency chips.
  - A completed node lights up, and **light flows along edges** to newly available nodes.
- **Preprint-style papers feed** with a citations counter. Famous papers spawn rival follow-ups in the ticker.
- **Talent cards:** poaching slides a card toward a rival's logo.

**Products and market**
- **Requests/s** plus a world activity map (canvas density, not individual dots).
- **Launch-day chart:** traffic against serving capacity, a latency gauge and a waitlist counter. Directly linked to the compute split.
- **Market share** as a stacked area against rivals, not a pie.
- **Tokens-served odometer.** A rolling odometer is acceptable here.

**Rivals**
- **Arena-Elo leaderboard:**
  - Rows slide when ranks change; your row is highlighted.
  - A crown for state of the art; a "days at #1" counter.
- **Benchmark saturation bars** climb toward 100%, then grey out with "solved", and a harder benchmark appears.
- **Compute race scatter** (log-scale, Epoch-style): your largest runs against theirs over time.

**Policy and world**
- **Hemicycle** of bill support. Seats shift with a colour change *and* a pattern change.
- **Jurisdiction map** with regulation icons; opinion diffuses as a slow choropleth.
- **Opinion sparkline** annotated with events ("deepfake scandal").
- **Hearing:** a dialogue-choice modal, one of the few modals.

**Safety**
- **Capability vs. alignment dual bars.** The visible gap is the risk.
- **Eval checklist chips** (✓/✗ plus colour). Red-team incidents go to the log.
- **Show risk as a band, not a false-precision number.** AI Lab Tycoon keeps its MISALIGN meter "hidden-ish" [18].
- **Late-game unease through subtle UI drift:** a log line the player didn't cause, a glyph that changes. Always readable, off under reduced motion.

**Mini-games** (skippable, later automatable, no reflex gates)
- Hyperparameter-sweep heatmap: reveal cells, explore vs. exploit.
- Chip floor-planning: a packing puzzle.
- Interpretability: label clusters on a feature-activation grid for an alignment multiplier.
- Red-team cards.
- Peer review: spot the flawed paper.

**Prestige and ambient**
- **New Paradigm transition:**
  - The UI collapses back to a single button, a Paperclips echo [2].
  - Counters roll down, then the next era skin fades in.
  - Legacy bonuses are framed as citations, alumni and open weights.
- **State-reactive news ticker** [20].
- **Lab vignette header** (GDT-style [12]): dorm → garage → office → campus → arcology.
- **"Why this number?" waterfall bar** in the inspector (base → each multiplier → total), as in AD's Multiplier Breakdown [3].
- **Era timeline scrubber** in Stats.

---

## Sources

1. Miner 2149 postmortem, https://xorpheous.itch.io/miner-2149/devlog/125956/miner-2149-postmortem-uiux-is-hard ; Keep Rolling comments, https://datamaru.itch.io/keep-rolling/comments ; https://itch.io/post/542400
2. Universal Paperclips analysis, https://oliz.io/blog/2022/game-analysis-universal-paperclips/ ; https://boardgamegeek.com/blogpost/108465/universal-paperclips
3. Antimatter Dimensions wiki and changelog, https://antimatterdimensions.wiki.gg/wiki/Antimatter_Dimensions ; https://antimatter-dimensions.fandom.com/wiki/Notations
4. InnoGames, huge numbers, https://blog.innogames.com/dealing-with-huge-numbers-in-idle-games/ ; Idle Capitalist, https://maxcana.itch.io/idle-capitalist/comments
5. Chrome timer throttling, https://developer.chrome.com/blog/timer-throttling-in-chrome-88
6. https://dev.to/gotoolsonline/why-your-setinterval-timer-drifts-in-background-tabs-k2a ; https://smartclock.app/blog/do-online-timers-run-in-background-tabs
7. Cookie Clicker store, https://steamcommunity.com/app/1454400/discussions/0/3830914462344984635/
8. Kittens Game reviews, https://apps.apple.com/us/app/kittens-game/id1198099725 ; https://game-solver.com/kittens-game/
9. Melvor Idle, https://apps.apple.com/us/app/melvor-idle/id1518963622 ; https://mod.io/g/melvoridle/m/wasd ; https://steamcommunity.com/app/1267910/discussions/0/4337609701284804840/
10. Evolve, https://coolidlegames.com/games/evolve-idle
11. Mobile thumb zones and safe areas, https://www.wandr.studio/blog/mobile-game-ui-design ; https://h-idris.com/blog/mobile-game-ui-design.html ; https://www.appnality.com/blog/guide-to-mobile-game-ui-ux-design/
12. Greenheart blog, https://www.greenheartgames.com/blog/ ; https://forum.greenheartgames.com/t/game-dev-tycoon-general-feedback-suggestions-rolling-thread-1/4700?page=7
13. tabular-nums, https://piccalil.li/blog/control-changing-numbers-with-font-variant-numeric/ ; https://gomakethings.com/preventing-layout-shift-with-numbers-using-css/
14. Hover on touch, https://www.72technologies.com/blog/hover-states-touch-devices-design-patterns ; https://forum.boardgamearena.com/viewtopic.php?t=16871
15. Bitburner, https://www.pcgamer.com/bitburner-is-an-idle-game-about-hacking-that-teaches-real-javascript/ ; https://steamcommunity.com/app/1812820/discussions/0/3280321473014313137/
16. Safari 7-day cap, https://progressivewebapps.com/platforms/ios-safari/ ; https://progressivewebapps.com/caching/storage-quotas/ ; https://github.com/LingYuYue1/KaiTuoYiShi/issues/28
17. Offline progress, https://github.com/Sasani-Likes-Penguins/Godot-Incremental-Game-Guide/blob/main/docs/reference/09-idle-mechanics.md ; https://edvins.io/rebuilding-the-welcome-back-mechanic-from-idle-games-in-react ; https://itch.io/post/14654594
18. AI-lab idle competitors, https://ailabtycoon.com/ ; https://firstask.itch.io/scale-the-lab/devlog/1721734/scale-the-lab-is-out-build-an-ai-startup-from-one-gpu-to-a-dyson-sphere ; https://galaxy.click/play/735 ; https://www.topincrementalgames.com/games/lab-tycoon
19. Factorio statistics, https://wiki.factorio.com/Production_statistics ; https://forums.factorio.com/viewtopic.php?t=95640
20. News tickers, https://cookieclicker.fandom.com/wiki/News_Ticker ; https://dan-simon.github.io/puzzles/blogposts/huntinality_2021_round_3.html
21. Player QoL complaints, https://itch.io/post/8825673 ; https://itch.io/post/8587167 ; https://itch.io/post/13774880 ; https://itch.io/post/5944945 ; https://extradavid.itch.io/coffee-drinker/comments
22. Notation preferences, https://revolutionidle.wiki.gg/wiki/Options ; https://steamcommunity.com/sharedfiles/filedetails/?id=2773222340
23. A Dark Room, https://www.pocketgamer.biz/feature/59277/shedding-light-the-making-of-a-dark-room/ ; https://www.thatsoftwaredude.com/content/1023/a-dark-room-text-game-review
24. Egg, Inc., https://www.gamezebo.com/reviews/egg-inc-review-eggs-cellent-fun/ ; https://playwanderer.online/game-reviews/egg-inc
25. Juice, https://falcon.so/resources/game-design/juice ; https://github.com/grapefrukt/juicy-breakout
26. Okabe-Ito, https://scifig.ai/blog/okabe-ito-color-palette-hex-codes
27. Reduced motion, https://a11ypath.com/guides/motion-and-animation/
28. Touch targets, https://lucky.graphics/learn/touch-target-size-wcag-apple-material-guide-2026/
29. PWA and safe areas, https://mobileviewer.github.io/pwa-mobile-testing-checklist-2026 ; https://github.com/tristrange/shotwise/pull/54
30. DOM batching, https://anmshpndy.com/cases/streaming-tokens-ui-buffer/ ; https://alexweblab.com/articles/layout-thrashing
31. Zachtronics, https://en.wikipedia.org/wiki/Shenzhen_I/O ; https://en.wikipedia.org/wiki/Exapunks
