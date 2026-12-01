/**
 * Words for the engine's report numbers (GDD §3.7 Reports). One builder per
 * kind; S6 adds 'launch'. [NEON] every label here is a placeholder.
 */
import type { Report } from '#engine/systems/models/index.ts';
import type { Game } from '#engine/game.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { command } from '#ui/bridge/command.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { ReportCard, type ReportCardProps, type ReportRow, type ReportTone } from '#ui/kit/ReportCard.tsx';

const tone = (x: number, eps = 0.005): ReportTone => (x > eps ? 'good' : x < -eps ? 'bad' : '');
const n = (r: Report, key: string): number => r.nums[key] ?? 0;

/** Explains how a finished pre-training run compared with its start-of-run forecast. [NEON] */
function forecastNote(delta: number, noise: number): string {
  if (Math.abs(delta) < 0.01) return 'right on forecast';
  const dir = delta > 0 ? 'over forecast' : 'under forecast';
  const computeShift = delta - noise;
  let why = 'near expected';
  if (noise >= 0.12) why = 'a very lucky seed';
  else if (noise >= 0.04) why = 'a lucky seed';
  else if (noise <= -0.12) why = 'a rough seed';
  else if (noise <= -0.04) why = 'an unlucky seed';
  else if (computeShift >= 0.03) why = 'more compute mid-run';
  else if (computeShift <= -0.03) why = 'less compute mid-run';
  return `${fmt.cDelta(delta)} ${dir}: ${why}`;
}

function runRows(r: Report): ReportRow[] {
  const rows: ReportRow[] = [
    { label: 'Compute', value: fmt.unit('flops', n(r, 'flop')), note: `${fmt.pct(n(r, 'util'))} of the train slice used` },
    { label: 'Ablations', value: n(r, 'keep') >= 1 ? 'skipped (YOLO)' : fmt.mult(n(r, 'keep')), note: n(r, 'keep') >= 1 ? 'all compute went into the run' : '20 % spent on checks' },
    { label: 'Algorithms', value: fmt.mult(n(r, 'algo')), note: 'from research, frozen at the start' },
  ];
  if (n(r, 'need') > 0) {
    rows.push({ label: 'Data', value: `${fmt.unit('tokens', n(r, 'fresh'))} fresh`, note: `${fmt.unit('tokens', n(r, 'reused'))} reused · needed ${fmt.unit('tokens', n(r, 'need'))}` });
    rows.push({ label: 'Data quality', value: fmt.mult(n(r, 'quality')) });
    if (n(r, 'penalty') > 0) rows.push({ label: 'Data shortfall', value: fmt.cDelta(-n(r, 'penalty')), tone: 'bad', note: 'not enough tokens' });
  }
  if (n(r, 'spike') > 0) rows.push({ label: 'Loss spike', value: fmt.cDelta(-n(r, 'spike')), tone: 'bad' });
  const delta = n(r, 'delta');
  rows.push({ label: 'Forecast', value: fmt.c(n(r, 'forecast')), note: forecastNote(delta, n(r, 'noise')), tone: tone(delta) });
  if (n(r, 'sizeOffset') !== 0) rows.push({ label: 'Size', value: fmt.cDelta(n(r, 'sizeOffset')), note: 'capability offset' });
  rows.push({ label: 'Capability', value: fmt.c(n(r, 'cap')), note: n(r, 'bar') > 0 ? `bar ${fmt.c(n(r, 'bar'))}` : undefined, tone: n(r, 'bar') > 0 ? tone(n(r, 'cap') - n(r, 'bar')) : '' });
  if (n(r, 'score') > 0) rows.push({ label: 'Review score', value: `${n(r, 'score').toFixed(1)} / 10`, note: `rank #${n(r, 'rank')}` });
  return rows;
}

/** RL report rows: only observable results (never exposes the hidden ceiling or % closed). [NEON] */
function rlRows(r: Report): ReportRow[] {
  const gain = n(r, 'gain');
  const prev = r.nums['prevGain'] ?? -1;
  let trendValue = 'First RL layer';
  let trendNote = 'more runs will show how much room is left';
  let trendTone: ReportTone = '';
  if (gain < 0.05) {
    trendValue = 'Fading';
    trendTone = 'bad';
    trendNote = prev >= 0 ? `down from ${fmt.cDelta(prev)} last run; consider a new base` : 'little gain left; consider a new base';
  } else if (prev > 0 && gain < prev * 0.75) {
    trendValue = 'Shrinking';
    trendNote = `down from ${fmt.cDelta(prev)} last run`;
  } else if (prev > 0) {
    trendValue = 'Holding up';
    trendNote = `previous run gained ${fmt.cDelta(prev)}`;
  }
  return [
    { label: 'Gain', value: fmt.cDelta(gain), tone: gain >= 0.05 ? 'good' : '', note: 'on benchmarks' },
    { label: 'Reward hacking', value: fmt.pct(n(r, 'hackShare')), tone: n(r, 'hackShare') > 0.25 ? 'bad' : '', note: `${fmt.cDelta(-n(r, 'hack'))} of the gain is not real` },
    { label: 'Benchmark vs real', value: `${fmt.c(n(r, 'bench'))} / ${fmt.c(n(r, 'real'))}` },
    { label: 'Returns', value: trendValue, tone: trendTone, note: trendNote },
  ];
}

function distillRows(g: Game, r: Report): ReportRow[] {
  const teacher = g.state.models.list.find((m) => m.id === r.tag);
  const noise = n(r, 'noise');
  const noiseNote = Math.abs(noise) >= 0.02 ? `${fmt.cDelta(noise)} from the run seed` : 'close to expected';
  return [
    { label: 'Teacher', value: teacher?.name ?? '—', note: `real capability ${fmt.c(n(r, 'teacherReal'))}` },
    { label: 'Size gap', value: fmt.cDelta(n(r, 'gap')), tone: 'bad', note: noiseNote },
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
    const method = g.content.tuning.models?.rlMethods.find((x) => x.id === r.tag)?.name ?? r.tag;
    const gain = n(r, 'gain');
    const prev = r.nums['prevGain'] ?? -1;
    const verdict =
      gain < 0.05
        ? { text: `The last run gained ${fmt.cDelta(gain)}; returns are fading. Consider a new base.`, tone: 'bad' as const }
        : prev > 0 && gain < prev * 0.75
          ? { text: `Gains are shrinking (${fmt.cDelta(prev)} → ${fmt.cDelta(gain)}).`, tone: '' as const }
          : undefined;
    return {
      kicker,
      title: `${m.name} · ${method}`,
      headline: { label: 'Benchmark capability', value: fmt.c(n(r, 'bench')) },
      rows: rlRows(r),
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
  if (r.kind === 'distill') return { kicker, title: m.name, headline: { label: 'Student capability', value: fmt.c(n(r, 'cap')) }, rows: distillRows(g, r) };
  const beat = n(r, 'bar') > 0 ? n(r, 'cap') - n(r, 'bar') : 0;
  return {
    kicker,
    title: m.name,
    headline: { label: 'Run C', value: fmt.c(n(r, 'runC')), note: `in ${n(r, 'days')} days` },
    rows: runRows(r),
    verdict: n(r, 'bar') > 0 ? { text: beat >= 0 ? `Above the bar by ${fmt.c(beat)}.` : `Below the bar by ${fmt.c(-beat)}.`, tone: tone(beat) } : undefined,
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
