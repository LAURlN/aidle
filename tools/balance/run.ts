/**
 * Balance bot CLI.
 *   npm run balance:quick   30 sim-minutes, active profile, 3 seeds (PR CI; warns only)
 *   npm run balance         2 sim-hours, active + casual profiles, 5 seeds
 * Options: --profile=<name> --minutes=<n> --seeds=<n>
 * Writes JSON to tools/balance/out/ and appends markdown to $GITHUB_STEP_SUMMARY when set.
 * Exits 1 only on unlock-spacing violations or engine errors, never on pacing drift.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { content } from '#content/index.ts';
import { markdownReport } from './report.ts';
import { PROFILES, runSim, unlockSpacingViolations, type SimResult } from './sim.ts';
import { greedyRoi } from './strategy.ts';

const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const quick = process.argv.includes('--quick');
const minutes = Number(arg('minutes') ?? (quick ? 30 : 120));
const seedCount = Number(arg('seeds') ?? (quick ? 3 : 5));
const profiles = arg('profile') ? [arg('profile')!] : quick ? ['active'] : Object.keys(PROFILES);

const outDir = join(import.meta.dirname, 'out');
mkdirSync(outDir, { recursive: true });

let violations = 0;
const sections: string[] = [];
for (const name of profiles) {
  const profile = PROFILES[name];
  if (!profile) throw new Error(`Unknown profile ${name}. Known: ${Object.keys(PROFILES).join(', ')}`);
  const results: SimResult[] = [];
  for (let seed = 1; seed <= seedCount; seed++) results.push(runSim(content, greedyRoi(profile.tapsPerSec), profile, minutes * 60, seed));
  violations += results.reduce((n, r) => n + unlockSpacingViolations(r.unlocks, content.pacing.unlockMinGapSec).length, 0);
  writeFileSync(join(outDir, `${name}.json`), JSON.stringify(results, null, 2));
  sections.push(markdownReport(results, content.pacing, `Balance: ${name}, ${minutes} min`));
}

const report = sections.join('\n\n');
console.log(report);
if (process.env['GITHUB_STEP_SUMMARY']) appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `${report}\n`);
if (violations > 0) process.exit(1);
