/**
 * World (GDD §3.9–3.10): the Hype and Heat gauges, incidents, safety coverage,
 * the board and its confidence, event outcomes, staff remarks and the Lab
 * Notebook. Tuning lives in `content.tuning.world`; without it the system is idle.
 *
 * Stats read:    `split.used.safety` (compute), `safety.need` (models: train part;
 *                S6 adds 0.03 × serve demand), `risk.incidentRate` (S6: incident
 *                EXPOSURE per year, Σ products base_form × (users/1e13)^0.5 × risk,
 *                before safety; the world applies (1 − 0.6 × coverage) × `incident.mult`),
 *                `incident.mult`, `research.leakRate` (research), `lab.bestReal.text`,
 *                `lab.bench.text`, `lab.benchGap.text` (models), `finance.runwayMo`,
 *                `finance.ownership`, `finance.valuation` (finance), `cost.*`, `income.*`,
 *                `staff.total`, `data.scrapedShare`, `hype.launchMult`.
 * Stats written: `safety.coverage`, `board.confidence`, `board.target` (B*, one line
 *                per term), `board.seats`, `board.ouster` (0/1), `world.incidentRate`,
 *                `world.utilityHit` (S6 adds it to every product's utility),
 *                `world.benchInflation`; seat upsides and timed outcome modifiers on
 *                any stat (e.g. `incident.mult`, `finance.valuationMult`, `cost.payroll`).
 * Resources:     `hype` and `heat` (gauges, 0–100), changed only here.
 * Request flags: see `outcomes.ts`. Raises card flags `world.card.*` that event triggers read.
 */
import type { WorldDef } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Id, Modifier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { netRate } from '#engine/systems/economy/selectors.ts';
import { boardTarget, computeFlows, drift, flowsChanged } from './formula.ts';
import { bump, driftGauges, gaugeOf } from './gauges.ts';
import { consumeRequests, duePending, expireTimed, forceIncident, rollIncidents, rollLeak } from './outcomes.ts';
import { initWorld, WORLD_SHAPES, type WorldState } from './state.ts';
import { notebook, remarks } from './talk.ts';

export type { Incident, TimedMod, WorldFlows, WorldState } from './state.ts';
export { REMARK_MARK } from './talk.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<WorldState>;

const DAYS_PER_MONTH = 365 / 12;
const src = (label: string) => ({ kind: 'system', id: 'world', label }) as const;
const fail = (reason: string): CommandResult => ({ ok: false, reason });

function history(ctx: Ctx, w: WorldDef): void {
  const s = ctx.slice;
  const month = Math.floor(ctx.state.time.day / DAYS_PER_MONTH);
  if (month <= s.historyMonth) return;
  s.historyMonth = month;
  s.heatHistory.push(gaugeOf(ctx.state, w, 'heat'));
  s.revenueHistory.push(s.flows.revenue);
  if (s.heatHistory.length > w.gauges.historyMonths) s.heatHistory.splice(0, s.heatHistory.length - w.gauges.historyMonths);
  if (s.revenueHistory.length > 13) s.revenueHistory.splice(0, s.revenueHistory.length - 13);
}

export const world = defineSystem({
  id: 'world',
  // After events (90): choices made this step are consumed in the same step.
  order: 95,
  init: initWorld,
  shapes: WORLD_SHAPES,

  tick(ctx) {
    const w = ctx.content.tuning.world;
    if (!w) return;
    const s = ctx.slice;
    consumeRequests(ctx, w);
    duePending(ctx, w);
    expireTimed(ctx);
    if (!s.hypeLive && isUnlocked(ctx.state, w.hypeUnlock)) {
      // Finance reads the gauge from now on instead of its default: lift it so valuation doesn't jump.
      s.hypeLive = true;
      bump(ctx.state, s, w, 'hype', 'investors', Math.max(0, w.hypeFloor - gaugeOf(ctx.state, w, 'hype')));
    }
    driftGauges(ctx.state, s, w, ctx.dtDays);
    if (isUnlocked(ctx.state, w.board.unlock)) s.confidence = drift(s.confidence, Math.min(100, Math.max(0, boardTarget(w, s.flows))), ctx.dtDays, w.board.halfLifeDays);
    rollIncidents(ctx, w);
    rollLeak(ctx, w);
    const net = ctx.content.byId.resources.has(w.cash) ? netRate(ctx.content, w.cash, ctx.stat) : 0;
    const next = computeFlows(ctx.state, s, ctx.content, w, ctx.stat, net);
    if (flowsChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
    history(ctx, w);
    // Remarks and notebook entries need day granularity at most: look once per in-game day.
    const today = Math.floor(ctx.state.time.day);
    if (today !== s.talkDay) {
      s.talkDay = today;
      remarks(ctx, w);
      notebook(ctx);
    }
  },

  repair(slice, content) {
    slice.seats = slice.seats.map((id) => (content.byId.boardSeats.has(id) ? id : ''));
    const ids = new Set(content.tuning.world?.outcomes.map((o) => o.id) ?? []);
    slice.pending = slice.pending.filter((p) => ids.has(p.id));
  },

  modifiers(state, s, content) {
    const w = content.tuning.world;
    if (!w) return [];
    const f = s.flows;
    const has = (id: string): boolean => content.byId.stats.has(id);
    const out: Modifier[] = [];
    const add = (stat: string, op: Modifier['op'], value: number, label: string): void => {
      if (has(stat) && Number.isFinite(value) && (op === 'mul' ? value !== 1 : value !== 0)) out.push({ stat, op, value, source: src(label) });
    };
    add('safety.coverage', 'flat', f.coverage, 'Safety compute ÷ safety work'); // [NEON]
    add('board.confidence', 'flat', s.confidence, 'Where the board stands'); // [NEON]
    add('board.target', 'flat', w.board.base, 'Baseline'); // [NEON]
    add('board.target', 'flat', f.bGap, 'Benchmarks vs. the bar');
    add('board.target', 'flat', f.bRunway, 'Runway');
    add('board.target', 'flat', f.bHeat, 'Heat');
    add('board.target', 'flat', -f.bPromises, 'Broken promises');
    s.seats.forEach((id, i) => {
      const def = content.byId.boardSeats.get(id);
      if (!def) return;
      add('board.target', 'flat', f.bSeats[i] ?? 0, def.name);
      for (const m of def.mods ?? []) add(m.stat, m.op, m.value, `${def.name} on the board`); // [NEON]
    });
    add('board.seats', 'flat', s.seats.filter(Boolean).length, 'Investor seats');
    add('board.ouster', 'flat', f.ouster, 'The board could oust you');
    add('world.incidentRate', 'flat', f.incidentRate, 'Exposure after safety and research');
    add('world.benchInflation', 'flat', f.inflation, 'Benchmarks above real capability');
    for (const m of s.timed) add(m.stat, m.op, m.value, m.label);
    // Ousting can't fire before the board exists, whatever the other numbers say.
    if (!isUnlocked(state, w.board.unlock)) return out.filter((m) => m.stat !== 'board.ouster');
    return out;
  },

  commands: {
    /** Staff remarks on or off (they still keep their timers, so unmuting doesn't flood the log). */
    mute(ctx: Ctx, p: { muted: boolean }): CommandResult {
      if (typeof p.muted !== 'boolean') return fail('Say on or off');
      ctx.slice.muted = p.muted;
      return { ok: true };
    },

    /** Dev panel: an incident of one severity, now. */
    incident(ctx: Ctx, p: { severity: Id }): CommandResult {
      const w = ctx.content.tuning.world;
      if (!w) return fail('No world rules');
      if (!forceIncident(ctx, w, p.severity)) return fail('Unknown severity');
      ctx.state.info.debugTouched = true;
      return { ok: true };
    },

    /** Dev panel: sets the board's confidence. */
    setConfidence(ctx: Ctx, p: { value: number }): CommandResult {
      if (!Number.isFinite(p.value)) return fail('Not a number');
      ctx.slice.confidence = Math.min(100, Math.max(0, p.value));
      ctx.state.info.debugTouched = true;
      ctx.markDirty();
      return { ok: true };
    },
  },
});
