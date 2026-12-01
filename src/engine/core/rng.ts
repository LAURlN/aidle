/**
 * Seeded RNG: sfc32 with its 128-bit state stored in the save. Each system
 * draws from its own stream, seeded by hash(seed, systemId), so adding a new
 * system never reshuffles the rolls of existing ones.
 */

export type RngState = [number, number, number, number];

/** FNV-1a 32-bit over a string. Also used for save checksums. */
export function fnv1a(text: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function seedStream(seed: number, streamId: string): RngState {
  const base = fnv1a(streamId, (seed >>> 0) ^ 0x9e3779b9);
  const s: RngState = [base, fnv1a(streamId, base) | 1, fnv1a(`${streamId}#`, base), (seed >>> 0) | 0];
  // Warm up so nearby seeds diverge.
  for (let i = 0; i < 12; i++) sfc32(s);
  return s;
}

/** Advances `s` in place and returns a float in [0, 1). */
export function sfc32(s: RngState): number {
  const [a, b, c, d] = s;
  const t = (((a + b) | 0) + d) | 0;
  s[3] = (d + 1) | 0;
  s[0] = b ^ (b >>> 9);
  s[1] = (c + (c << 3)) | 0;
  const r = (c << 21) | (c >>> 11);
  s[2] = (r + t) | 0;
  return (t >>> 0) / 4294967296;
}

export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** True with probability `p`. */
  chance(p: number): boolean;
  /** Index picked proportionally to `weights` (all ≥ 0, at least one > 0). */
  weighted(weights: readonly number[]): number;
}

/** Wraps a stored stream. Mutates `state` so the save always holds the latest position. */
export function rngFrom(state: RngState): Rng {
  const next = (): number => sfc32(state);
  return {
    next,
    chance: (p) => next() < p,
    weighted(weights) {
      let total = 0;
      for (const w of weights) total += w;
      let roll = next() * total;
      for (let i = 0; i < weights.length; i++) {
        roll -= weights[i] ?? 0;
        if (roll < 0) return i;
      }
      return weights.length - 1;
    },
  };
}

/** Probability that a Poisson event with `ratePerHour` happens within `dt` seconds. */
export const hazard = (ratePerHour: number, dt: number): number => 1 - Math.exp((-ratePerHour * dt) / 3600);
