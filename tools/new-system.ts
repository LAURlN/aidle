/**
 * Scaffolds a new engine system from tools/templates/system:
 *   npm run new:system -- energy
 * Creates src/engine/systems/<id>/{index.ts,<id>.test.ts}, then regenerates the
 * registry so the system is live. Next steps: .claude/skills/add-system/SKILL.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const id = process.argv[2] ?? '';
if (!/^[a-z][a-z0-9_]*$/.test(id)) {
  console.error('Usage: npm run new:system -- <id>   (snake_case, e.g. energy or data_market)');
  process.exit(1);
}
const name = id.replace(/(^|_)([a-z0-9])/g, (_m, _s: string, c: string) => c.toUpperCase());
// The registry imports each system by its camelCase id (see tools/gen-registry.ts).
const camel = name.charAt(0).toLowerCase() + name.slice(1);
const dest = join(ROOT, 'src/engine/systems', id);
if (existsSync(dest)) {
  console.error(`src/engine/systems/${id} already exists.`);
  process.exit(1);
}

mkdirSync(dest, { recursive: true });
const templates = join(ROOT, 'tools/templates/system');
for (const file of readdirSync(templates)) {
  const text = readFileSync(join(templates, file), 'utf8').replaceAll('__id__', id).replaceAll('__Name__', name).replaceAll('__camel__', camel);
  writeFileSync(join(dest, file.replaceAll('__id__', id)), text);
}
execFileSync(process.execPath, [join(ROOT, 'tools/gen-registry.ts')], { stdio: 'inherit' });
console.log(`Created src/engine/systems/${id}/. Next: follow .claude/skills/add-system/SKILL.md.`);
