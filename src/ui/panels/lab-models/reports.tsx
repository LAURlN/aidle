/**
 * Words for the engine's report numbers (GDD §3.7 Reports). One builder per
 * kind; S6 adds 'launch'. [NEON] every label here is a placeholder.
 */
import { capToAiIndex, modelContender } from '#engine/systems/models/bench.ts';
import type { ModelEntry, Report } from '#engine/systems/models/index.ts';
import type { Game } from '#engine/game.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { command } from '#ui/bridge/command.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { ReportCard, type ReportCardProps, type ReportRow, type ReportTone } from '#ui/kit/ReportCard.tsx';

const tone = (x: number, eps = 0.05): ReportTone => (x > eps ? 'good' : x < -eps ? 'bad' : '');
const n = (r: Report, key: string): number => r.nums[key] ?? 0;

/** Explains how a finished pre-training run compared with its start-of-run forecast. [NEON] */
function forecastNote(deltaAi: number, deltaC: number, noise: number): string {
  if (Math.abs(deltaC) < 0.01) return 'right on forecast';
  const dir = deltaC > 0 ? 'over forecast' : 'under forecast';
  const computeShift = deltaC - noise;
  let why = 'near expected';
  if (noise >= 0.12) why = 'a very lucky seed';
  else if (noise >= 0.04) why = 'a lucky seed';
  else if (noise <= -0.12) why = 'a rough seed';
  else if (noise <= -0.04) why = 'an unlucky seed';
  else if (computeShift >= 0.03) why = 'more compute mid-run';
  else if (computeShift <= -0.03) why = 'less compute mid-run';
  return `${fmt.aiDelta(deltaAi)} pts ${dir}: ${why}`;
}

function runRows(g: Game, m: ModelEntry, r: Report): ReportRow[] {
  const toAi = (cap: number): number => capToAiIndex(g.content, g.state.models.bench, m.area, cap, m.focus);
  const actualCap = n(r, 'cap');
  const actualAi = toAi(actualCap);
  const forecastCap = n(r, 'forecast') + n(r, 'sizeOffset');
  const forecastAi = toAi(forecastCap);
  const deltaAi = actualAi - forecastAi;
  const rows: ReportRow[] = [
    { label: 'Compute', value: fmt.unit('flops', n(r, 'flop')), note: `${fmt.pct(n(r, 'util'))} of the train slice used` },
    { label: 'Ablations', value: n(r, 'keep') >= 1 ? 'skipped (YOLO)' : fmt.mult(n(r, 'keep')), note: n(r, 'keep') >= 1 ? 'all compute went into the run' : '20 % spent on checks' },
    { label: 'Algorithms', value: fmt.mult(n(r, 'algo')), note: 'from research, frozen at the start' },
  ];
  if (n(r, 'need') > 0) {
    rows.push({ label: 'Data', value: `${fmt.unit('tokens', n(r, 'fresh'))} fresh`, note: `${fmt.unit('tokens', n(r, 'reused'))} reused · needed ${fmt.unit('tokens', n(r, 'need'))}` });
    rows.push({ label: 'Data quality', value: fmt.mult(n(r, 'quality')) });
    if (n(r, 'penalty') > 0) {
      const lossAi = toAi(actualCap + n(r, 'penalty')) - actualAi;
      rows.push({ label: 'Data shortfall', value: `${fmt.aiDelta(-lossAi)} pts`, tone: 'bad', note: 'not enough tokens' });
    }
  }
  if (n(r, 'spike') > 0) {
    const spikeAi = toAi(actualCap + n(r, 'spike')) - actualAi;
    rows.push({ label: 'Loss spike', value: `${fmt.aiDelta(-spikeAi)} pts`, tone: 'bad' });
  }
  rows.push({ label: 'Forecast', value: fmt.ai(forecastAi), note: forecastNote(deltaAi, n(r, 'delta'), n(r, 'noise')), tone: tone(deltaAi) });
  const bar = n(r, 'bar');
  const barAi = bar > 0 ? capToAiIndex(g.content, g.state.models.bench, m.area, bar) : 0;
  rows.push({
    label: 'AI Index',
    value: fmt.ai(actualAi),
    note: bar > 0 ? `world bar ${fmt.ai(barAi)}` : undefined,
    tone: bar > 0 ? tone(actualAi - barAi) : '',
  });
  if (n(r, 'score') > 0) rows.push({ label: 'Review score', value: `${n(r, 'score').toFixed(1)} / 10`, note: `rank #${n(r, 'rank')}` });
  return rows;
}

/** RL report rows: only observable results (never exposes the hidden ceiling or % closed). [NEON] */
function rlRows(g: Game, m: ModelEntry, r: Report): ReportRow[] {
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const extra = modelContender(m, methods).extra;
  const toAi = (cap: number): number => capToAiIndex(g.content, g.state.models.bench, m.area, cap, m.focus, extra);
  const gain = n(r, 'gain');
  const prev = r.nums['prevGain'] ?? -1;
  const benchAi = toAi(n(r, 'bench'));
  const beforeAi = toAi(n(r, 'bench') - gain);
  const gainAi = Math.max(0, benchAi - beforeAi);
  const realAi = toAi(n(r, 'real'));
  const hackAi = Math.max(0, benchAi - realAi);
  const prevAi = prev >= 0 ? Math.max(0, beforeAi - toAi(n(r, 'bench') - gain - prev)) : -1;
  let trendValue = 'First RL layer';
  let trendNote = 'more runs will show how much room is left';
  let trendTone: ReportTone = '';
  if (gain < 0.05) {
    trendValue = 'Fading';
    trendTone = 'bad';
    trendNote = prev >= 0 ? `down from ${fmt.aiDelta(prevAi)} pts last run; consider a new base` : 'little gain left; consider a new base';
  } else if (prev > 0 && gain < prev * 0.75) {
    trendValue = 'Shrinking';
    trendNote = `down from ${fmt.aiDelta(prevAi)} pts last run`;
  } else if (prev > 0) {
    trendValue = 'Holding up';
    trendNote = `previous run gained ${fmt.aiDelta(prevAi)} pts`;
  }
  return [
    { label: 'Gain', value: `${fmt.aiDelta(gainAi)} pts`, tone: gain >= 0.05 ? 'good' : '', note: 'on AI Index' },
    { label: 'Reward hacking', value: fmt.pct(n(r, 'hackShare')), tone: n(r, 'hackShare') > 0.25 ? 'bad' : '', note: `${fmt.aiDelta(-hackAi)} pts of the gain is not real` },
    { label: 'Benchmark vs real', value: `${fmt.ai(benchAi)} / ${fmt.ai(realAi)}` },
    { label: 'Returns', value: trendValue, tone: trendTone, note: trendNote },
  ];
}

function distillRows(g: Game, m: ModelEntry, r: Report): ReportRow[] {
  const teacher = g.state.models.list.find((x) => x.id === r.tag);
  const toAi = (cap: number): number => capToAiIndex(g.content, g.state.models.bench, m.area, cap, m.focus);
  const teacherAi = toAi(n(r, 'teacherReal'));
  const studentAi = toAi(n(r, 'cap'));
  const noise = n(r, 'noise');
  const noiseAi = studentAi - toAi(n(r, 'cap') - noise);
  const noiseNote = Math.abs(noise) >= 0.02 ? `${fmt.aiDelta(noiseAi)} pts from the run seed` : 'close to expected';
  return [
    { label: 'Teacher', value: teacher?.name ?? '—', note: `real AI Index ${fmt.ai(teacherAi)}` },
    { label: 'Size gap', value: `${fmt.aiDelta(studentAi - teacherAi)} pts`, tone: 'bad', note: noiseNote },
    { label: 'Compute', value: fmt.unit('flops', n(r, 'flop')), note: 'no data needed' },
  ];
}

function launchRows(r: Report): ReportRow[] {
  const fill = n(r, 'fill');
  return [
    { label: 'Demand', value: fmt.rate('tokens', n(r, 'demand')), note: `${fmt.unit('flopsRate', n(r, 'flops'))} to serve it` },
    { label: 'Served', value: fmt.pct(fill), tone: fill < 0.95 ? 'bad' : 'good', note: fill < 0.95 ? 'the Serve slice is short' : 'enough compute' },
    { label: 'Market share', value: fmt.pct(n(r, 'share')), note: `${fmt.pct(n(r, 'pick'))} of buyers pick it` },
    { label: 'Revenue', value: `${fmt.unit('money', n(r, 'revenueMo'))} a month`, note: `margin ${fmt.pct(n(r, 'margin'))}`, tone: tone(n(r, 'margin') - 0.3) },
    { label: 'Hype from the launch', value: fmt.signed(n(r, 'hype')), tone: tone(n(r, 'hype')) },
    { label: 'Incidents', value: `${fmt.num(n(r, 'incident'))} a year`, tone: n(r, 'incident') > 1 ? 'bad' : '' },
  ];
}

const KIND: Record<string, string> = { run: 'Run report', rl: 'RL report', distill: 'Distillation report', launch: 'Launch report' };

/** Card props for a report, or null when its model is gone. */
export function reportProps(g: Game, r: Report): ReportCardProps | null {
  const m = g.state.models.list.find((x) => x.id === r.model);
  if (!m) return null;
  const kicker = `${KIND[r.kind] ?? 'Report'} · ${fmt.day(r.day, g.content)}`;
  if (r.kind === 'rl') {
    const methods = g.content.tuning.models?.rlMethods ?? [];
    const extra = modelContender(m, methods).extra;
    const toAi = (cap: number): number => capToAiIndex(g.content, g.state.models.bench, m.area, cap, m.focus, extra);
    const method = methods.find((x) => x.id === r.tag)?.name ?? r.tag;
    const gain = n(r, 'gain');
    const prev = r.nums['prevGain'] ?? -1;
    const benchAi = toAi(n(r, 'bench'));
    const beforeAi = toAi(n(r, 'bench') - gain);
    const gainAi = Math.max(0, benchAi - beforeAi);
    const prevAi = prev >= 0 ? Math.max(0, beforeAi - toAi(n(r, 'bench') - gain - prev)) : -1;
    const verdict =
      gain < 0.05
        ? { text: `The last run gained ${fmt.aiDelta(gainAi)} pts; returns are fading. Consider a new base.`, tone: 'bad' as const }
        : prev > 0 && gain < prev * 0.75
          ? { text: `Gains are shrinking (${fmt.aiDelta(prevAi)} → ${fmt.aiDelta(gainAi)} pts).`, tone: '' as const }
          : undefined;
    return {
      kicker,
      title: `${m.name} · ${method}`,
      headline: { label: 'AI Index', value: fmt.ai(benchAi) },
      rows: rlRows(g, m, r),
      verdict,
    };
  }
  if (r.kind === 'launch') {
    const p = g.state.models.products.find((x) => x.id === r.tag);
    const score = n(r, 'score');
    return {
      kicker,
      title: p?.name ?? m.name,
      headline: { label: 'Review score', value: `${score.toFixed(1)} / 10` },
      rows: launchRows(r),
      verdict: { text: score >= 7 ? 'Reviewers liked it.' : score >= 5 ? 'Reviews were mixed.' : 'Reviewers panned it.', tone: tone(score - 6, 0.5) },
    };
  }
  if (r.kind === 'distill') {
    const studentAi = capToAiIndex(g.content, g.state.models.bench, m.area, n(r, 'cap'), m.focus);
    return { kicker, title: m.name, headline: { label: 'Student AI Index', value: fmt.ai(studentAi) }, rows: distillRows(g, m, r) };
  }
  const actualAi = capToAiIndex(g.content, g.state.models.bench, m.area, n(r, 'cap'), m.focus);
  const bar = n(r, 'bar');
  const barAi = bar > 0 ? capToAiIndex(g.content, g.state.models.bench, m.area, bar) : 0;
  const beatAi = bar > 0 ? actualAi - barAi : 0;
  return {
    kicker,
    title: m.name,
    headline: { label: 'AI Index', value: fmt.ai(actualAi), note: `in ${n(r, 'days')} days` },
    rows: runRows(g, m, r),
    verdict: bar > 0 ? { text: beatAi >= 0 ? `Above the world bar by ${fmt.ai(beatAi)} pts.` : `Below the world bar by ${fmt.ai(-beatAi)} pts.`, tone: tone(beatAi) } : undefined,
  };
}

/** One report by id; `dismiss` closes it as the unread one. */
export function ReportById({ id, dismiss = false }: { id: string; dismiss?: boolean }) {
  // Reports never change once written, so the id is the whole dependency.
  const props = reportPropsFor(id);
  if (!props) return null;
  return <ReportCard {...props} onDismiss={dismiss ? () => command('models/dismissReport', {}) : undefined} />;
}

function reportPropsFor(id: string): ReportCardProps | null {
  const g = game();
  const r = g.state.models.reports.find((x) => x.id === id);
  return r ? reportProps(g, r) : null;
}

/** The newest report the player has not closed (shown on the Training tab). */
export function UnreadReport() {
  const id = useView((g) => g.state.models.unread, []).value;
  return id ? <ReportById key={id} id={id} dismiss /> : null;
}
