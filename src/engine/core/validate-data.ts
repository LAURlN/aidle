/**
 * Validation of the S5 Data content (sources, the data tuning and the Corpus
 * Garden). Called from `validateContent`, which passes its condition checker.
 */
import type { Content } from './content.ts';
import type { Cond } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;
const KINDS = ['public', 'crawl', 'licence', 'oneoff', 'optin', 'synthetic'];

export function validateData(c: Content, cond: (where: string, x: Cond) => void): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const pos = (x: number | undefined): boolean => x !== undefined && Number.isFinite(x) && x > 0;
  const seen = new Set<string>();
  for (const s of c.dataSources) {
    const where = `data source ${s.id}`;
    if (seen.has(s.id)) err('dataSources', `duplicate id "${s.id}"`);
    seen.add(s.id);
    if (!ID_RE.test(s.id)) err('dataSources', `id "${s.id}" is not snake_case`);
    if (!KINDS.includes(s.kind)) err(where, `unknown kind "${s.kind}"`);
    if (!pos(s.quality)) err(where, 'quality must be > 0');
    if (s.kind === 'licence' && !(pos(s.yieldPerYear) && pos(s.costPerYear))) err(where, 'a licence needs yieldPerYear and costPerYear > 0');
    if (s.kind === 'oneoff' && !(pos(s.tokens) && pos(s.price))) err(where, 'a one-off needs tokens and price > 0');
    if (s.maxPlots !== undefined && !(s.maxPlots >= 0)) err(where, 'maxPlots must be ≥ 0');
    if (s.when) cond(where, s.when);
    for (const k of Object.keys(s.fit ?? {})) if (!c.byId.stats.has(`data.fit.${k}`)) err(where, `unknown fit stat "data.fit.${k}"`);
  }
  const dd = c.tuning.data;
  if (!dd) return errors;
  const where = 'tuning.data';
  for (const id of [dd.cash, dd.fresh, dd.seen]) if (!c.byId.resources.has(id)) err(where, `unknown resource "${id}"`);
  for (const id of [dd.textUnlock, dd.gardenUnlock]) if (!c.byId.unlocks.has(id)) err(where, `unknown unlock "${id}"`);
  if (!c.byId.curves.has(dd.crawl.stockCurve)) err(where, `unknown curve "${dd.crawl.stockCurve}"`);
  const kindOf = (id: string): string | undefined => c.byId.dataSources.get(id)?.kind;
  if (kindOf(dd.crawl.source) !== 'crawl') err(where, `crawl source "${dd.crawl.source}" must be a crawl`);
  if (kindOf(dd.synthetic.source) !== 'synthetic') err(where, `synthetic source "${dd.synthetic.source}" must be synthetic`);
  if (kindOf(dd.optIn.source) !== 'optin') err(where, `opt-in source "${dd.optIn.source}" must be an opt-in`);
  cond(`${where}.optIn`, dd.optIn.when);
  if (!(dd.crawl.maxShare > 0 && dd.crawl.maxShare <= 1)) err(where, 'crawl.maxShare must be in (0, 1]');
  for (const share of dd.crawl.choices) if (!(share > 0 && share <= dd.crawl.maxShare)) err(where, `crawl choice ${share} must be in (0, maxShare]`);
  if (!(dd.reusedWeight >= 0 && dd.reusedWeight <= 1)) err(where, 'reusedWeight must be in [0, 1]');
  const g = dd.garden;
  if (!(Number.isInteger(g.cols) && Number.isInteger(g.rows) && g.cols > 0 && g.rows > 0)) err(where, 'the garden needs whole cols and rows > 0');
  const combos = new Set<string>();
  for (const combo of g.combos) {
    if (combos.has(combo.id) || !ID_RE.test(combo.id)) err(where, `combo id "${combo.id}" is a duplicate or not snake_case`);
    combos.add(combo.id);
    if (combo.tags.some((t) => t === '')) err(where, `combo ${combo.id} has an empty tag`);
    for (const k of Object.keys(combo.fit ?? {})) if (!c.byId.stats.has(`data.fit.${k}`)) err(where, `combo ${combo.id}: unknown fit stat "data.fit.${k}"`);
  }
  return errors;
}
