/**
 * Validation of the S2 Infra content (hardware, facilities, fleet and compute
 * tuning). Called from `validateContent`.
 */
import type { Content } from './content.ts';
import { SPLIT_SLICES } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;

export function validateInfra(c: Content): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const curve = (where: string, id: string | undefined): void => {
    if (id !== undefined && !c.byId.curves.has(id)) err(where, `unknown curve "${id}"`);
  };
  for (const [kind, list] of [['hardware', c.hardware], ['facilities', c.facilities]] as const) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      if (!ID_RE.test(item.id)) err(kind, `id "${item.id}" is not snake_case`);
    }
  }
  for (const h of c.hardware) {
    const where = `hardware ${h.id}`;
    for (const [k, v] of [['peak', h.peak], ['price', h.price], ['kw', h.kw]] as const) if (!(v > 0) || !Number.isFinite(v)) err(where, `${k} must be > 0`);
    if (!(h.leadDays >= 0)) err(where, 'leadDays must be ≥ 0');
    if (h.quota !== undefined && !(h.quota >= 1)) err(where, 'quota must be ≥ 1');
    curve(where, h.leadCurve);
  }
  for (const f of c.facilities) {
    const where = `facility ${f.id}`;
    if (!(f.kwCap > 0)) err(where, 'kwCap must be > 0');
    if (!(f.pue >= 1)) err(where, 'pue must be ≥ 1');
    if (!(f.lease >= 0 && f.setup >= 0 && f.leadDays >= 0)) err(where, 'lease, setup and leadDays must be ≥ 0');
    curve(where, f.elecCurve);
  }
  const fleet = c.tuning.fleet;
  if (fleet) {
    if (!c.byId.resources.has(fleet.cash)) err('tuning.fleet', `unknown cash resource "${fleet.cash}"`);
    for (const s of fleet.startCards) if (!c.byId.hardware.has(s.gen)) err('tuning.fleet', `unknown start card "${s.gen}"`);
    for (const id of [fleet.gpusPerInfraCurve, fleet.spotCurve]) curve('tuning.fleet', id);
    for (const id of [fleet.facilitiesUnlock, fleet.exchangeUnlock, fleet.autopilotUnlock]) if (!c.byId.unlocks.has(id)) err('tuning.fleet', `unknown unlock "${id}"`);
    if (!c.facilities.some((f) => f.start)) err('tuning.fleet', 'needs a start facility');
  }
  const compute = c.tuning.compute;
  if (compute) {
    // Slice unlocks may name rows a later slice adds (launch_table, safety); only the Split's own is checked.
    if (!c.byId.unlocks.has(compute.splitUnlock)) err('tuning.compute', `unknown unlock "${compute.splitUnlock}"`);
    if (!compute.presets.some((p) => p.id === compute.defaultPreset)) err('tuning.compute', `unknown default preset "${compute.defaultPreset}"`);
    for (const p of compute.presets) {
      const total = SPLIT_SLICES.reduce((a, s) => a + (p.shares[s] ?? 0), 0);
      if (Math.abs(total - 1) > 1e-9) err(`preset ${p.id}`, 'shares must sum to 1');
    }
  }
  return errors;
}
