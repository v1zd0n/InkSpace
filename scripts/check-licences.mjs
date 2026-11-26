// Checks the licences of everything that ships with the project (production dependencies of
// every workspace package). The project is GPL v3: code dependencies must be MIT, BSD, ISC,
// Apache-2.0 or otherwise GPL-compatible. Fonts are assets, not code: SIL OFL 1.1 is allowed for
// font packages only (docs/fonts.md). Run with `pnpm check:licences`; CI runs it on every PR.
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Licences allowed for code (SPDX ids). */
export const allowedLicences = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  '0BSD',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  'MPL-2.0',
  'Unlicense',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Zlib',
  'LGPL-2.1-or-later',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'GPL-2.0-or-later',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
]);

/** Licences allowed only for packages whose name starts with the prefix. */
export const assetLicences = [
  { licence: 'OFL-1.1', prefix: '@fontsource/' },
  { licence: 'OFL-1.1', prefix: '@fontsource-variable/' },
];

/**
 * "(MIT OR Apache-2.0)" → [["MIT"], ["Apache-2.0"]]: one allowed choice is enough.
 * "(Apache-2.0 AND MIT)" → [["Apache-2.0", "MIT"]]: a choice needs all of its licences allowed.
 */
function choices(licence) {
  return licence
    .replace(/[()]/g, '')
    .split(/\s+OR\s+/)
    .map((choice) =>
      choice
        .split(/\s+AND\s+/)
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .filter((choice) => choice.length > 0);
}

/**
 * The packages whose licence is not allowed, from the JSON of `pnpm licenses list --json`
 * ({ [licence]: [{ name, versions }] }).
 */
export function licenceProblems(report) {
  const problems = [];
  for (const [licence, packages] of Object.entries(report)) {
    for (const { name, versions } of packages) {
      const allowed = (part) =>
        allowedLicences.has(part) ||
        assetLicences.some((asset) => asset.licence === part && name.startsWith(asset.prefix));
      const ok = choices(licence).some((choice) => choice.every(allowed));
      if (!ok) problems.push({ name, versions, licence });
    }
  }
  return problems.sort((a, b) => a.name.localeCompare(b.name));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const output = execSync('pnpm licenses list --json --prod -r', {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const problems = licenceProblems(JSON.parse(output));
  if (problems.length) {
    console.error('Dependencies with licences the project does not allow (GPL v3, see CLAUDE.md):');
    for (const { name, versions, licence } of problems) {
      console.error(`  ${name}@${versions.join(', ')}: ${licence}`);
    }
    process.exit(1);
  }
  console.log('All production dependencies have allowed licences.');
}
