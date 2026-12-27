#!/usr/bin/env node
// Writes AI/evidence/commits-<area>.txt: every commit that changed each area of the project
// (hash, date, author, subject), the history the AI declaration (AI/README.md, Раздел В) points
// to. Run again before handing the project in: `node scripts/ai-evidence.mjs`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The areas of the declaration's records Б01–Б07 and the paths each covers. */
export const areas = {
  studio: ['apps/studio'],
  packages: ['packages'],
  api: ['services/api'],
  'build-deploy-runtime': ['services/build', 'services/deploy', 'services/runtime'],
  agent: ['services/agent'],
  vision: ['services/vision'],
  docs: ['docs', 'README.md'],
};

/** The `git log` arguments for one area, oldest commits last. */
export function logArgs(paths, branch = 'HEAD') {
  return ['log', branch, '--no-merges', '--date=short', '--format=%h %ad %an %s', '--', ...paths];
}

function main() {
  const dir = resolve('AI/evidence');
  mkdirSync(dir, { recursive: true });
  for (const [name, paths] of Object.entries(areas)) {
    const log = execFileSync('git', logArgs(paths), { encoding: 'utf8' });
    writeFileSync(join(dir, `commits-${name}.txt`), log);
    console.log(`${name}: ${log.split('\n').filter(Boolean).length} commits`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
