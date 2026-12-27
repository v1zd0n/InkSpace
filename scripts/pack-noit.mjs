#!/usr/bin/env node
// Builds the archive the НОИТ regulation asks for (Приложение 1): `<registration number>.zip`
// with the committed repository under `project/`, plus `docs/noit/<number>.pdf`, `presentation/`
// and `demo/`. Only committed files go in (git archive), so nothing local or secret slips in.
//
//   node scripts/pack-noit.mjs --reg 1234 [--doc file.pdf] [--pptx f.pptx] [--slides f.pdf]
//                              [--demo video.mp4] [--guide user-guide.pdf] [--out dir]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

/** The files the regulation names that must be in the repository itself. */
export const requiredInRepository = [
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
  'docs/installation.md',
  'docs/architecture.md',
  'docs/testing.md',
  'docs/security.md',
  'docs/online-addresses.md',
  'docs/third-party-resources.md',
  'AI/README.md',
];

/**
 * Where each extra file goes in the archive, under its required name.
 * @param {{ reg: string, doc?: string, pptx?: string, slides?: string, demo?: string, guide?: string }} options
 * @returns {{ from: string, folder: string, name: string }[]}
 */
export function extraFiles({ reg, doc, pptx, slides, demo, guide }) {
  if (!/^[\p{L}\p{N}_-]+$/u.test(reg ?? '')) {
    throw new Error('The registration number (--reg) may only have letters, digits, - and _.');
  }
  const extras = [];
  if (doc) extras.push({ from: doc, folder: 'project/docs/noit/', name: `${reg}.pdf` });
  if (guide) extras.push({ from: guide, folder: 'project/docs/', name: 'user-guide.pdf' });
  if (pptx) extras.push({ from: pptx, folder: 'project/presentation/', name: 'presentation.pptx' });
  if (slides)
    extras.push({ from: slides, folder: 'project/presentation/', name: 'presentation.pdf' });
  if (demo) extras.push({ from: demo, folder: 'project/demo/', name: 'demo-video.mp4' });
  return extras;
}

/**
 * The arguments of `git archive`: each extra file under its folder, then the tree under
 * `project/`. `--prefix` applies to the `--add-file` options after it and to the tree.
 * @param {{ out: string, tree: string, staged: { path: string, folder: string }[] }} options
 */
export function archiveArgs({ out, tree, staged }) {
  const args = ['archive', '--format=zip', `--output=${out}`];
  for (const { path, folder } of staged) args.push(`--prefix=${folder}`, `--add-file=${path}`);
  args.push('--prefix=project/', tree);
  return args;
}

/** Repository files the regulation needs that are missing at `tree`. */
export function missingFiles(listed) {
  const present = new Set(listed);
  return requiredInRepository.filter((file) => !present.has(file));
}

function main() {
  const { values } = parseArgs({
    options: {
      reg: { type: 'string' },
      doc: { type: 'string' },
      pptx: { type: 'string' },
      slides: { type: 'string' },
      demo: { type: 'string' },
      guide: { type: 'string' },
      tree: { type: 'string', default: 'HEAD' },
      out: { type: 'string', default: '.' },
    },
  });
  const extras = extraFiles(values);
  for (const { from } of extras) {
    if (!existsSync(from)) throw new Error(`Not found: ${from}`);
  }

  const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
  const listed = git(['ls-tree', '-r', '--name-only', values.tree]).split('\n');
  const missing = missingFiles(listed);
  if (missing.length) throw new Error(`Missing in ${values.tree}: ${missing.join(', ')}`);
  if (git(['status', '--porcelain']).trim()) {
    console.warn('Uncommitted changes are not in the archive (it is built from the commit).');
  }

  // Each extra file is copied under its required name, since --add-file keeps the file's name.
  const staging = mkdtempSync(join(tmpdir(), 'pack-noit-'));
  try {
    const staged = extras.map(({ from, folder, name }, index) => {
      const dir = join(staging, String(index));
      mkdirSync(dir);
      const path = join(dir, name);
      copyFileSync(from, path);
      return { path, folder };
    });
    const out = resolve(values.out, `${values.reg}.zip`);
    git(archiveArgs({ out, tree: values.tree, staged }));
    console.log(`Wrote ${out}`);
    const absent = ['doc', 'pptx', 'slides', 'demo', 'guide'].filter((key) => !values[key]);
    if (absent.length) console.warn(`Not included (no option given): ${absent.join(', ')}`);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
