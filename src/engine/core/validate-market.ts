/**
 * Validation of the S6 content: segments, Launch Table options, rivals'
 * product rows and market tuning. Called from `validateContent`.
 */
import type { Content } from './content.ts';
import { AREAS, type Cond } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;

export function validateMarket(c: Content, cond: (where: string, when: Cond) => void): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const axes = new Set(c.focus.map((f) => f.id));
  const segs = c.byId.segments;
  const opts = c.byId.launchOptions;
  for (const [kind, list] of [['segments', c.segments], ['launchOptions', c.launchOptions]] as const) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      if (!ID_RE.test(item.id)) err(kind, `id "${item.id}" is not snake_case`);
    }
  }
  for (const s of c.segments) {
    const where = `segment ${s.id}`;
    if (!(AREAS as readonly string[]).includes(s.area)) err(where, `unknown area "${s.area}"`);
    if (s.size.length === 0) err(where, 'needs size anchors');
    s.size.forEach(([x, y], i) => {
      if (!Number.isFinite(x) || !(y > 0)) err(where, 'size anchors need a finite year and a positive $');
      if (i > 0 && !(x > (s.size[i - 1]?.[0] ?? -Infinity))) err(where, 'size anchors must be sorted by year');
    });
    if (!(s.pref > 0) || !(s.a >= 0) || !(s.b >= 0) || !Number.isFinite(s.q0) || !(s.incident >= 0)) err(where, 'needs pref > 0, a ≥ 0, b ≥ 0, a finite q0 and incident ≥ 0');
    for (const f of s.focus) {
      if (axes.size > 0 && !axes.has(f.axis)) err(where, `unknown focus axis "${f.axis}"`);
      if (f.when) cond(where, f.when);
    }
    if (s.when) cond(where, s.when);
  }
  for (const o of c.launchOptions) {
    const where = `launch option ${o.id}`;
    for (const id of [...Object.keys(o.fit ?? {}), ...Object.keys(o.segFit ?? {})]) if (!segs.has(id)) err(where, `unknown segment "${id}"`);
    if (o.when) cond(where, o.when);
    if (o.kind === 'form') {
      const fit = Object.keys(o.fit ?? {});
      if (fit.length === 0) err(where, 'a form needs at least one segment in fit');
      if (new Set(fit.map((id) => segs.get(id)?.area)).size > 1) err(where, 'a form sells in one area only');
      if (o.needsRl !== undefined && !(c.tuning.models?.rlMethods ?? []).some((m) => m.id === o.needsRl)) err(where, `unknown RL method "${o.needsRl}"`);
    }
    if (o.kind === 'price' && !(o.mult !== undefined && o.mult > 0)) err(where, 'a price band needs mult > 0');
    if (o.kind === 'personality' && !(o.risk === undefined || o.risk >= 0)) err(where, 'risk must be ≥ 0');
    if (o.kind === 'announce' && !(o.bonus !== undefined && o.bonus >= 0 && (o.costShare ?? 0) >= 0)) err(where, 'an announcement needs bonus ≥ 0 and costShare ≥ 0');
  }
  for (const r of c.rivals) {
    const where = `rival ${r.id}`;
    if (r.personality !== undefined && opts.get(r.personality)?.kind !== 'personality') err(where, `unknown personality "${r.personality}"`);
    for (const f of r.products?.forms ?? []) if (opts.get(f.form)?.kind !== 'form') err(where, `unknown form "${f.form}"`);
    for (const id of Object.keys(r.products?.segFit ?? {})) if (!segs.has(id)) err(where, `unknown segment "${id}"`);
  }
  const t = c.tuning.market;
  if (t) {
    if (!c.byId.unlocks.has(t.gates.launch)) err('tuning.market', `unknown unlock "${t.gates.launch}"`);
    if (!(t.adoptWidth > 0) || !(t.qualityWidth > 0) || !(t.launch.halfLifeDays > 0) || !(t.unserved.step > 0)) err('tuning.market', 'widths, the half-life and the unserved step must be > 0');
    if (!(t.priceFloor > 0) || !(t.incident.ref > 0) || !(t.hype.neutral > 0)) err('tuning.market', 'priceFloor, incident.ref and hype.neutral must be > 0');
    if (!c.byId.stats.has(t.polish.staffStat)) err('tuning.market', `unknown stat "${t.polish.staffStat}"`);
    for (const kind of ['form', 'price', 'announce'] as const) if (!c.launchOptions.some((o) => o.kind === kind)) err('tuning.market', `needs at least one ${kind} option`);
  }
  return errors;
}
