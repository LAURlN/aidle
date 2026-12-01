# Claude Code skill candidates for an incremental/idle browser game

Research only. Nothing was installed, cloned, or executed. Facts come from GitHub page captures and search snippets. "Unverified" means the item was not opened directly. Stars are approximate and were read from listing pages.

Relevance scale: 5 = use directly, 1 = marginal.

## Ranked candidates

### 1. frontend-design (official)
- **URL:** https://github.com/anthropics/skills/tree/main/skills/frontend-design
- **Source:** Official Anthropic (anthropics/skills, Apache-2.0 per listing).
- **Trust:** Repo shows about 202.8k stars.
- **What it does:** General UI design guidance that pushes away from generic AI-looking interfaces. Auto-applies to frontend work or runs via `/frontend-design`.
- **Files:** `SKILL.md`, `LICENSE.txt`. No scripts.
- **Relevance:** 5. Core for heavy-UI polish.

### 2. webapp-testing (official)
- **URL:** https://github.com/anthropics/skills/tree/main/skills/webapp-testing
- **Source:** Official Anthropic.
- **Trust:** Same repo as above.
- **What it does:** Has the agent write Python Playwright scripts against a local app, run them headless, and inspect the DOM, console logs, and screenshots. Includes a server lifecycle helper.
- **Files:** `SKILL.md`, `LICENSE.txt`, `scripts/` (includes `with_server.py` per search snippet, not fully verified), `examples/`. **Contains executables: Python scripts.** Review before running.
- **Relevance:** 5. Smoke and E2E testing, mobile viewport checks.

### 3. addyosmani/web-quality-skills
- **URL:** https://github.com/addyosmani/web-quality-skills
- **Source:** Known individual (Addy Osmani, Chrome engineering). MIT license.
- **Trust:** About 3.2k stars, 273 forks.
- **What it does:** Six skills: `web-quality-audit`, `performance`, `core-web-vitals` (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1), `accessibility` (WCAG 2.2), `seo`, `best-practices`.
- **Files:** Could not confirm `skills/` contents. No scripts visible at repo root. **Scripts: unverified.**
- **Relevance:** 5. Best single bundle for performance, a11y, and mobile quality gates.

### 4. 84emllc/claude-wcag-skill
- **URL:** https://github.com/84emllc/claude-wcag-skill
- **Source:** Individual or small org (unverified).
- **Trust:** Star count not seen. Unverified.
- **What it does:** WCAG 2.2 A/AA audit method and checklist, plus verbatim W3C spec text for citation. Install is a clone plus symlink.
- **Files/scripts:** Unverified.
- **Relevance:** 4. Good for keyboard and screen-reader rules on HUD and menus.

### 5. OpenAI game-ui-frontend (game UI split)
- **URL:** https://mcpservers.org/agent-skills/openai/game-ui-frontend (listing page; original repo not confirmed)
- **Source:** Listed as OpenAI. Attribution unverified via the listing.
- **Trust:** Unverified.
- **What it does:** Separates rendering from UI. Game world in canvas or WebGL, text-heavy UI in DOM. Directly matches a heavy-UI idle game.
- **Files/scripts:** Unverified.
- **Relevance:** 4.

### 6. OpenAI frontend-design variant with game rules (fcakyon)
- **URL:** https://github.com/fcakyon/claude-codex-settings/blob/main/plugins/frontend-design-skills/skills/openai-frontend-design/SKILL.md
- **Source:** Individual (fcakyon) repackaging an OpenAI-style frontend skill.
- **Trust:** Unverified.
- **What it does:** Frontend design guidance with game-specific rules. Says to produce real art assets rather than canvas-drawn placeholder shapes for game concepts.
- **Files/scripts:** Single SKILL.md as far as seen.
- **Relevance:** 3. Useful asset guidance, but it overlaps with #1.

### 7. davila7/claude-code-templates — game-development
- **URL:** https://github.com/davila7/claude-code-templates/tree/main/cli-tool/components/skills/creative-design/game-development
- **Source:** Known individual (davila7). Repo about 30K stars per search snippet.
- **What it does:** General game-development guidance with a `references/` folder.
- **Files:** `SKILL.md`, `references/`. No executables seen.
- **Relevance:** 3. General, not idle-specific.

### 8. rampstackco/claude-skills — performance-optimization and accessibility-audit
- **URL:** https://github.com/rampstackco/claude-skills
- **Source:** Small org (unverified).
- **Trust:** Unverified.
- **What it does:** Performance skill covers LCP, INP, CLS, bundle size, with an audit template. Accessibility skill targets WCAG 2.1 AA.
- **Files/scripts:** Unverified.
- **Relevance:** 3. Overlaps with #3; use as a second opinion.

### 9. LeahyCC/claude-skills — wcag-accessibility
- **URL:** https://github.com/LeahyCC/claude-skills
- **Source:** Individual (unverified).
- **Trust:** Claims "verified against official specifications." Stars not seen.
- **What it does:** WCAG 2.2 AA checklist, claims 50 of 50 success criteria. Install via `npx skills add`.
- **Files/scripts:** Unverified. `npx` install means it runs code, so review first.
- **Relevance:** 3.

### 10. Game Balancing skill (skillsdirectory listing)
- **URL:** https://www.skillsdirectory.com/skills/neversight-game-balancing
- **Source:** Individual (neversight), unverified.
- **What it does:** Resource sinks and faucets, XP curves, difficulty scaling. Closest general fit to idle economy tuning.
- **Files/scripts:** Unverified.
- **Relevance:** 3.

### 11. abagames/claude-one-button-game-creation
- **URL:** https://github.com/abagames/claude-one-button-game-creation/blob/main/CLAUDE.md
- **Source:** Individual (abagames, a known game developer).
- **What it does:** Not a skill folder; it is a CLAUDE.md. Includes a pattern of turning balance-critical idle claims into implementation invariants. Idea is useful even though the game genre is different.
- **Files/scripts:** Markdown only per the listing.
- **Relevance:** 3, mainly for the invariants pattern.

### 12. dyodeinc/claude-skill-pagespeed
- **URL:** https://github.com/dyodeinc/claude-skill-pagespeed
- **Source:** Small org (unverified).
- **What it does:** Core Web Vitals audits using CrUX field data and the PageSpeed Insights API. Single, compare, and batch modes.
- **Files/scripts:** Unverified. Calls external Google APIs, so it needs an API key and sends URLs out.
- **Relevance:** 3, for post-deploy checks on the GitHub Pages site.

### 13. playwright-skill (lackeyjb)
- **URL:** https://skillsllm.com/skill/playwright-skill (listing; the GitHub repo is lackeyjb's, not confirmed)
- **Source:** Individual (unverified).
- **Trust:** About 3K stars per listing.
- **What it does:** JavaScript Playwright. Has the agent write custom test code, run it, and return screenshots and console output. Fits a TypeScript stack better than the Python `webapp-testing`.
- **Files/scripts:** Likely contains runnable JS. Unverified.
- **Relevance:** 3.

### 14. skills-hub.ai game-engine and web-game
- **URLs:** https://skills-hub.ai/skills/github-copilot-game-engine and https://skills-hub.ai/skills/web-game
- **Source:** Third-party aggregator. Original authors not confirmed.
- **What it does:** Scaffolds HTML5/Canvas games or Phaser 3, PixiJS, or Three.js projects.
- **Files/scripts:** Unverified.
- **Relevance:** 2. Useful for canvas patterns only if the originals are checked.

## Not recommended as a web-game dependency

- **canvas-design** (official, https://github.com/anthropics/skills/tree/main/skills/canvas-design): static posters and PDF/PNG art. Relevance 1–2.
- **web-artifacts-builder** (official, https://github.com/anthropics/skills/tree/main/skills/web-artifacts-builder): has a `scripts/` folder, aimed at Claude artifacts rather than a deployed Vite app. Relevance 2.
- **dataviz** is a local skill already present in this environment, not a web candidate. It is relevant for the idle game's charts and stat tiles.

## Notes for the team

- Only #1 and #2 are verified as official. #2 includes Python scripts. Review them before any agent runs them.
- Trust signals are weak for most community entries. Check each repo's commit history and code before use.
- Gaps: no verified idle or incremental-game skill was found. The closest matches are #10 and #11. Mobile input, GitHub Pages deployment, and Vite setup need project-specific instructions rather than a published skill.
- Many search results were third-party aggregators (skillsdirectory, skills.sh, skills-hub.ai, mcpservers.org, claudedirectory). Prefer GitHub originals.
