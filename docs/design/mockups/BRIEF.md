# Mockup brief: AIdle main screen (shared by all mockup designers)

Read first:
- `docs/design/direction.md`: the game's design direction. This is the spec.
- `docs/research/ui-ux.md` §13 (rulebook), §14 (screen architecture), §15 (visual idea bank).
- `.claude/skills/frontend-design/SKILL.md`: design-quality guidance. In particular, avoid the generic "AI-generated" looks it lists.

## What to build

A **single self-contained HTML file** (inline CSS and JS; Google Fonts allowed; no other external requests) that mocks the AIdle main screen in the **Lab hub, mid-game (Era 3)**. It must be **responsive**:
- **Desktop ≥1024 px:** rail + main pane + inspector, or your own better layout that respects the direction doc.
- **Mobile <600 px:** HUD, single pane, bottom nav, one-thumb.

It should feel **alive**: numbers tick, the training run progresses, the loss curve draws, the hero animates subtly. Make the Split draggable, the hub tabs selectable (other hubs may show a simple placeholder), and the decision-card buttons dismiss their card. Respect `prefers-reduced-motion`. This is a look-and-feel mockup, not the game; no real logic is needed.

## Shared scenario (use these exact facts so mockups are comparable)

- Lab: **Halcyon** (player's lab). Date **2022 Q4**, Era 3 "Chat Window".
- Resources: Cash **$48.2M** (+$310K/s) · Compute **2.4 EFLOP/s** · Data **1.8T tokens** (+4.1B/s) · Insight **3,420** (+12/s) · Hype **61**.
- Gauges: **Heat 34%** (rising slowly) · **Drift low** (simple in Era 3; the apparent/verified band arrives in Era 4).
- Best model: **Chatterbox 3, C 23.4**. Training: **Chatterbox 4**, target **C 24.1**, **63%**, ETA **4m 12s**, loss tracking slightly *below* the dashed scaling-law forecast (good).
- Split: **Train 45 / Serve 35 / Research 15 / Safety 5**.
- Leaderboard (C): **Ajar 23.9** (#1) · **Halcyon 23.4** · **PondMind 23.2** · **Caveat Labs 22.8** · **Para Platforms 22.5** · **DeepSeep 22.1**. DeepSeep is distilling you.
- Decision Tray (2 cards):
  1. **"Familiar refusal."** DeepSeep's new model answers "As a model trained by Halcyon…". Options: *Rate-limit the API* (−8% Serve revenue) · *Sue* (costs Influence later; slows them) · *Let it slide*.
  2. **"Series C."** Pick your valuation: higher means more cash now and a higher bar your next model must clear (Hype Debt).
- Lab list rows (examples): **A100 nodes ×184** (+5 PFLOP/s each, $1.9M) · **InfiniBand fabric upgrade** · **Research engineers ×41** · **Corpus Garden: 3 plots ready to harvest**.
- Hubs: **Lab** (active) · **Research** (badge: 2 papers ready) · **Market** · **Infra** (power 84% of cap) · **World** (locked, unlocks in Era 4).
- Optional ticker line: *"Ajar's demo video was 'lightly edited,' Ajar confirms."*

## Deliverables (in `docs/design/mockups/`)

- `<id>.html`: the mockup.
- `<id>-desktop.png` (1440×900) and `<id>-mobile.png` (390×844) screenshots.
- `<id>.md`: ≤300 words covering your palette (named hex values), type, the hero concept, and the 2–3 choices you're proudest of.

Screenshot with headless Edge (PowerShell syntax):

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu --hide-scrollbars --virtual-time-budget=4000 --force-device-scale-factor=1 --window-size=1440,900 --screenshot="C:\Users\LeoGo\.t3\projects\aidle\docs\design\mockups\<id>-desktop.png" "file:///C:/Users/LeoGo/.t3/projects/aidle/docs/design/mockups/<id>.html"
```

Use `--window-size=390,844` for mobile. **Look at your screenshots** (view the PNGs) and iterate at least twice: fix clutter, overlap, illegible text, weak hierarchy and anything that reads as a generic template. Touch no files outside `docs/design/mockups/`, except reading.
