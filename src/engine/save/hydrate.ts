/**
 * Hydration: rebuilds a full, type-correct state by walking the DEFAULT state
 * and taking each value from the raw save only when it has the right type.
 * - Missing keys get defaults, so additive changes never need a migration.
 * - Unknown keys are dropped (and reported).
 * - Non-finite numbers fall back to the default (decisions.md D1).
 * - Dynamic collections (lists, open maps) are described by `Shape`s keyed by
 *   dotted path, with `*` for any key or index.
 * - A `null` template accepts any primitive or null.
 */
import type { Shape } from '../core/system.ts';

export interface HydrateReport {
  /** Paths that were missing, mistyped or non-finite and fell back to a default. */
  defaulted: string[];
  /** Paths present in the save but not in the current schema. */
  dropped: string[];
}

type Json = unknown;

const isObject = (x: Json): x is Record<string, Json> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isPrimitive = (x: Json): boolean => typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x));
/** Defaults are plain JSON, so a JSON round-trip is a full deep copy (structuredClone is not in the pure lib). */
const clone = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));
const join = (path: string, key: string): string => (path ? `${path}.${key}` : key);

export function hydrate<T>(defaults: T, raw: Json, shapes: Record<string, Shape>): { value: T; report: HydrateReport } {
  const report: HydrateReport = { defaulted: [], dropped: [] };
  const value = walk(defaults, raw, '', '', shapes, report) as T;
  return { value, report };
}

/** `path` is the concrete path (for reports); `key` is the shape-lookup path with `*`s. */
function walk(def: Json, raw: Json, path: string, key: string, shapes: Record<string, Shape>, report: HydrateReport): Json {
  const shape = shapes[key];
  if (shape) {
    if ('list' in shape) {
      if (!Array.isArray(raw)) return fallback(def, path, report, raw);
      return raw.map((item, i) => walk(shape.list, item, join(path, String(i)), join(key, '*'), shapes, report));
    }
    if (!isObject(raw)) return fallback(def, path, report, raw);
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = walk(shape.map, v, join(path, k), join(key, '*'), shapes, report);
    // Keys the default state seeds (e.g. one entry per area) survive even if the save lacks them.
    if (isObject(def)) for (const [k, v] of Object.entries(def)) if (!(k in out)) out[k] = clone(v);
    return out;
  }

  if (def === null) return raw === null || isPrimitive(raw) ? raw : fallback(def, path, report, raw);
  if (typeof def === 'number') return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback(def, path, report, raw);
  if (typeof def === 'string' || typeof def === 'boolean') return typeof raw === typeof def ? raw : fallback(def, path, report, raw);

  if (Array.isArray(def)) {
    // Fixed-length tuples (e.g. RNG state): all-or-nothing.
    if (!Array.isArray(raw) || raw.length !== def.length) return fallback(def, path, report, raw);
    return def.map((d, i) => walk(d, raw[i], join(path, String(i)), join(key, String(i)), shapes, report));
  }

  if (isObject(def)) {
    if (!isObject(raw)) return fallback(def, path, report, raw);
    const out: Record<string, Json> = {};
    for (const [k, d] of Object.entries(def)) {
      out[k] = k in raw ? walk(d, raw[k], join(path, k), join(key, k), shapes, report) : fallback(d, join(path, k), report, undefined);
    }
    for (const k of Object.keys(raw)) if (!(k in def)) report.dropped.push(join(path, k));
    return out;
  }
  return clone(def);
}

function fallback(def: Json, path: string, report: HydrateReport, raw: Json): Json {
  report.defaulted.push(raw === undefined ? `${path} (missing)` : path);
  return clone(def);
}
