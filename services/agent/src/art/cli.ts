// Paints the pictures of a manifest on AI Horde, with the key from the root .env:
//
//   pnpm --filter @ssb/agent art <manifest.json> [--dry-run] [--only id,id] [--brush sdxl]
//   pnpm --filter @ssb/agent art <manifest.json> --pick id=2 [--pick id=1]
//
// Candidates go to .local/art/<manifest name>/<id>/ (1.png, 2.png, … and sheet.png to compare
// them); --pick saves the chosen one as WebP where the manifest says. The key is never printed.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { removeBackground } from '../drawing/background.js';
import { hasCutoutAlpha, hordeSettings } from '../drawing/horde.js';
import { brushes, type BrushName, brushNames } from './brush.js';
import { type ArtJob, kudosCost, runArtJob } from './hordeJob.js';
import { artPrompt } from './kits.js';
import {
  type ArtImage,
  type ArtManifest,
  loadManifest,
  paintedSize,
  savedWidth,
} from './manifest.js';
import { contactSheet, exportPicture } from './sheet.js';

const root = fileURLToPath(new URL('../../../../', import.meta.url));

export interface ArtArgs {
  manifest: string;
  dryRun: boolean;
  only: string[];
  picks: { id: string; candidate: number }[];
  /** Another model than the style's own (its candidates go to a folder of their own). */
  brush?: BrushName;
  /** How many pictures wait in the queue of AI Horde at once. */
  parallel: number;
}

/** Reads the command line; throws with a sentence on what is wrong. */
export function parseArgs(argv: readonly string[]): ArtArgs {
  const args: ArtArgs = { manifest: '', dryRun: false, only: [], picks: [], parallel: 3 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--only') args.only.push(...(argv[++index] ?? '').split(',').filter(Boolean));
    else if (arg === '--brush') {
      const name = argv[++index] as BrushName;
      if (!brushNames.includes(name)) throw new Error(`--brush takes ${brushNames.join(' or ')}`);
      args.brush = name;
    } else if (arg === '--parallel') {
      const count = Number(argv[++index]);
      if (!Number.isInteger(count) || count < 1 || count > 16)
        throw new Error('--parallel takes a number from 1 to 16');
      args.parallel = count;
    } else if (arg === '--pick') {
      const match = /^([a-z0-9-]+)=(\d)$/.exec(argv[++index] ?? '');
      if (!match) throw new Error('--pick takes id=number, e.g. --pick event-scene=2');
      args.picks.push({ id: match[1]!, candidate: Number(match[2]) });
    } else if (!arg.startsWith('--') && !args.manifest) args.manifest = arg;
    else throw new Error(`Unknown argument ${arg}`);
  }
  if (!args.manifest) throw new Error('Name a manifest, e.g. apps/studio/art/templates.json');
  return args;
}

/** The job of one picture of a manifest: its prompt, size, candidates and upscaling. */
export function jobOf(image: ArtImage, brush?: BrushName): ArtJob {
  return {
    ...artPrompt(image, brush && brushes[brush]),
    ...paintedSize(image),
    count: image.candidates,
    transparent: image.kind === 'cutout',
    ...(image.kind === 'scene' && image.upscale ? { postProcessing: ['RealESRGAN_x2plus'] } : {}),
  };
}

const folderOf = (manifest: ArtManifest, id: string, brush?: BrushName) =>
  join(root, '.local', 'art', brush ? `${manifest.name}-${brush}` : manifest.name, id);

async function paint(
  manifest: ArtManifest,
  image: ArtImage,
  signal: AbortSignal,
  brush?: BrushName,
) {
  const settings = hordeSettings();
  const job = jobOf(image, brush);
  const folder = folderOf(manifest, image.id, brush);
  await mkdir(folder, { recursive: true });
  const started = Date.now();
  let last = '';
  // A job sent before a stop is followed again, never sent twice (it would cost kudos twice).
  const ticket = join(folder, 'job.json');
  const resume = await readFile(ticket, 'utf8')
    .then((text) => (JSON.parse(text) as { id?: string }).id)
    .catch(() => undefined);
  if (resume) console.log(`${image.id}: following the job sent before`);
  const results = await runArtJob(job, settings, {
    signal,
    ...(resume ? { resume } : {}),
    onQueued: (id) => writeFile(ticket, JSON.stringify({ id })),
    onProgress: (progress) => {
      const line = `${image.id}: ${progress.phase}${progress.position != null ? `, #${progress.position} in the queue` : ''}${progress.seconds != null ? `, ~${progress.seconds}s` : ''}`;
      if (line !== last) console.log(line);
      last = line;
    },
  });
  const pictures: Buffer[] = [];
  for (const [index, result] of results.entries()) {
    let bytes = result.bytes;
    if (image.kind === 'cutout' && !(await hasCutoutAlpha(bytes))) {
      await writeFile(join(folder, `${index + 1}-raw.webp`), bytes);
      bytes = await removeBackground(bytes, signal);
    }
    await writeFile(join(folder, `${index + 1}.png`), bytes);
    pictures.push(bytes);
  }
  await writeFile(join(folder, 'sheet.png'), await contactSheet(pictures));
  await rm(ticket, { force: true });
  await writeFile(
    join(folder, 'prompt.json'),
    JSON.stringify(
      {
        prompt: job.prompt,
        negative: job.negative,
        models: results.map((result) => result.model),
        seeds: results.map((result) => result.seed),
      },
      null,
      2,
    ),
  );
  console.log(
    `${image.id}: ${results.length} candidates in ${Math.round((Date.now() - started) / 1000)}s → ${join(folder, 'sheet.png')}`,
  );
}

async function pick(manifest: ArtManifest, id: string, candidate: number) {
  const image = manifest.images.find((item) => item.id === id);
  if (!image) throw new Error(`${id} is not in ${manifest.name}`);
  const folder = folderOf(manifest, id);
  const files = await readdir(folder);
  if (!files.includes(`${candidate}.png`)) throw new Error(`${id} has no candidate ${candidate}`);
  const picture = await exportPicture(await readFile(join(folder, `${candidate}.png`)), {
    width: savedWidth(image),
    kind: image.kind,
  });
  const out = join(root, manifest.out);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, `${id}.webp`), picture);
  console.log(
    `${id}: candidate ${candidate} → ${join(manifest.out, `${id}.webp`)} (${Math.round(picture.byteLength / 1024)} KB)`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const from = process.env.INIT_CWD ?? process.cwd();
  const path = isAbsolute(args.manifest) ? args.manifest : resolve(from, args.manifest);
  const manifest = await loadManifest(path);
  if (args.picks.length) {
    for (const { id, candidate } of args.picks) await pick(manifest, id, candidate);
    return;
  }
  const images = manifest.images.filter(
    (image) => !args.only.length || args.only.includes(image.id),
  );
  if (args.dryRun) {
    let total = 0;
    for (const image of images) {
      const kudos = await kudosCost(jobOf(image, args.brush), hordeSettings());
      total += kudos;
      console.log(`${image.id}: ${kudos} kudos`);
      // AI Horde answers a few requests a second; a short wait keeps it answering.
      await new Promise((done) => setTimeout(done, 1500));
    }
    console.log(`All: ${total} kudos`);
    return;
  }
  const controller = new AbortController();
  process.once('SIGINT', () => controller.abort());
  // A few pictures wait in the queue at once; each starts as soon as one before it is done.
  const queue = [...images];
  const worker = async () => {
    for (let image = queue.shift(); image; image = queue.shift()) {
      try {
        await paint(manifest, image, controller.signal, args.brush);
      } catch (error) {
        if (controller.signal.aborted) throw error;
        console.error(
          `${image.id}: failed (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.parallel, images.length) }, worker));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
