/**
 * Architecture rules enforced independently of any linter:
 * - engine, content and shared code are pure (no DOM, clocks, randomness, storage, UI);
 * - content is data: it imports only engine types and other content;
 * - UI styles take every color from the theme tokens;
 * - generated files are not hand-edited (covered by `npm run gen:check`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../..');

function files(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...files(rel, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(rel.split(sep).join('/'));
  }
  return out;
}

const source = (rel: string): string =>
  readFileSync(join(ROOT, rel), 'utf8')
    // Strip comments so documentation may name the forbidden things.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** Source with string literals blanked, so prose like "a context window" can't trip the global checks. */
const code = (rel: string): string =>
  source(rel)
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``');

const importsOf = (text: string): string[] => [...text.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2] ?? '');

const PURE_DIRS = ['src/engine', 'src/content', 'src/shared'];
const pureFiles = PURE_DIRS.flatMap((d) => files(d, ['.ts'])).filter((f) => !f.endsWith('.test.ts'));

const FORBIDDEN_CALLS: [RegExp, string][] = [
  [/\bMath\.random\b/, 'Math.random (use the seeded per-system RNG)'],
  [/\bDate\.now\b|\bnew Date\b/, 'wall clocks (time enters only as dt; inject nowMs)'],
  [/\bperformance\./, 'performance (no clocks in the sim)'],
  [/\b(window|document|navigator|localStorage|sessionStorage|indexedDB)\b/, 'browser globals'],
  [/\b(setTimeout|setInterval|requestAnimationFrame)\b/, 'timers (the loop lives in ui/bridge)'],
  [/\bprocess\./, 'Node globals'],
];

describe('engine purity', () => {
  it('finds the pure sources', () => {
    expect(pureFiles.length).toBeGreaterThan(20);
  });

  it.each(pureFiles)('%s uses no forbidden globals', (file) => {
    const text = code(file);
    for (const [re, what] of FORBIDDEN_CALLS) expect(re.test(text), `${file} uses ${what}`).toBe(false);
  });

  it.each(pureFiles)('%s imports only pure modules', (file) => {
    for (const spec of importsOf(source(file))) {
      const bad = spec.startsWith('#ui/') || spec.startsWith('#platform/') || spec.startsWith('preact') || spec.startsWith('@preact/') || spec.startsWith('node:') || spec.endsWith('.css');
      expect(bad, `${file} imports ${spec}`).toBe(false);
    }
  });

  it('content imports only engine types and other content', () => {
    for (const file of files('src/content', ['.ts'])) {
      for (const spec of importsOf(source(file))) {
        const ok = spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('#content/') || spec === '#engine/core/content.ts' || spec === '#engine/core/types.ts';
        expect(ok, `${file} imports ${spec}`).toBe(true);
      }
    }
  });

  it('the engine never imports content (content is injected)', () => {
    for (const file of files('src/engine', ['.ts']).filter((f) => !f.endsWith('.test.ts'))) {
      expect(importsOf(source(file)).some((s) => s.startsWith('#content/')), `${file} imports content`).toBe(false);
    }
  });
});

describe('theme tokens', () => {
  const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab|color-mix)\(/;

  it.each(files('src/ui', ['.css', '.tsx', '.ts']).filter((f) => !f.startsWith('src/ui/theme/')))('%s takes colors from tokens only', (file) => {
    const lines = source(file).split('\n');
    const offenders = lines.filter((l) => COLOR.test(l) && !l.includes('var(--'));
    expect(offenders, `${file} hard-codes colors; use var(--…) from ui/theme/tokens.css`).toEqual([]);
  });
});

describe('repo layout', () => {
  it('keeps source files small (≤ 400 lines)', () => {
    const big = [...files('src', ['.ts', '.tsx', '.css']), ...files('tools', ['.ts'])]
      .filter((f) => !f.endsWith('.gen.ts'))
      .map((f) => [f, readFileSync(join(ROOT, f), 'utf8').split('\n').length] as const)
      .filter(([, n]) => n > 400);
    expect(big.map(([f, n]) => `${relative('.', f)}: ${n}`)).toEqual([]);
  });
});
