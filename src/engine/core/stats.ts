/**
 * Stats: named numbers computed from a base plus modifiers, with an `explain()`
 * that lists every source so tooltips can say why a value is what it is.
 *
 *   value = clamp(((base + Σflat) × (1 + Σinc) × Πmul) ^ Πpow)
 */
import type { StatDef } from './content.ts';
import type { Id, ModOp, Modifier, ModSpec, ModSource } from './types.ts';

export interface Explanation {
  stat: Id;
  base: number;
  /** Modifiers in stacking order (flat, inc, mul, pow). */
  lines: Modifier[];
  /** Value before clamping. */
  raw: number;
  total: number;
}

const OP_ORDER: Record<ModOp, number> = { flat: 0, inc: 1, mul: 2, pow: 3 };

export function combine(base: number, mods: readonly Modifier[]): number {
  let flat = 0;
  let inc = 0;
  let mul = 1;
  let pow = 1;
  for (const m of mods) {
    if (m.op === 'flat') flat += m.value;
    else if (m.op === 'inc') inc += m.value;
    else if (m.op === 'mul') mul *= m.value;
    else pow *= m.value;
  }
  const linear = (base + flat) * (1 + inc) * mul;
  return pow === 1 ? linear : Math.sign(linear) * Math.abs(linear) ** pow;
}

const clampTo = (def: StatDef, x: number): number => Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, x));

/** Resolves a level-scaled spec: flat/inc scale linearly, mul/pow compound. */
export function resolveMod(spec: ModSpec, source: ModSource, level = 1): Modifier {
  if (!spec.perLevel) return { stat: spec.stat, op: spec.op, value: spec.value, source };
  const value = spec.op === 'flat' || spec.op === 'inc' ? spec.value * level : spec.value ** level;
  return { stat: spec.stat, op: spec.op, value, source, level };
}

/** A cache of every stat's value for one set of modifiers. Rebuilt when marked dirty. */
export class StatTable {
  private readonly defs: ReadonlyMap<Id, StatDef>;
  private readonly values = new Map<Id, number>();
  private byStat = new Map<Id, Modifier[]>();

  constructor(defs: ReadonlyMap<Id, StatDef>) {
    this.defs = defs;
  }

  rebuild(mods: readonly Modifier[]): void {
    this.byStat = new Map();
    for (const m of mods) {
      const list = this.byStat.get(m.stat);
      if (list) list.push(m);
      else this.byStat.set(m.stat, [m]);
    }
    this.values.clear();
    for (const def of this.defs.values()) {
      this.values.set(def.id, clampTo(def, combine(def.base, this.byStat.get(def.id) ?? [])));
    }
  }

  /** Unknown ids are a content bug (validateContent catches them); they read as NaN to surface loudly. */
  get(id: Id): number {
    return this.values.get(id) ?? Number.NaN;
  }

  explain(id: Id): Explanation {
    const def = this.defs.get(id);
    const base = def?.base ?? Number.NaN;
    const lines = [...(this.byStat.get(id) ?? [])].sort((a, b) => OP_ORDER[a.op] - OP_ORDER[b.op]);
    const raw = combine(base, lines);
    return { stat: id, base, lines, raw, total: def ? clampTo(def, raw) : raw };
  }
}
