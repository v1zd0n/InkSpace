import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { defaultTokens, type Site } from '@ssb/schema';
import { type FixtureName, fixtures } from '@ssb/schema/fixtures';

import { buildSite, writeSite } from './build.js';

const usage = [
  'Usage:',
  '  pnpm --filter @ssb/build site <site.json> <output folder> [--media <folder>]',
  '  pnpm --filter @ssb/build site --fixture <name> <output folder>',
  `Fixtures: ${Object.keys(fixtures).join(', ')}`,
].join('\n');

/** A one-page site around a sample page of @ssb/schema, for trying the build. */
export function fixtureSite(name: string): Site {
  const page = fixtures[name as FixtureName];
  if (!page) throw new Error(`Unknown fixture "${name}".\n${usage}`);
  return { pages: [page], tokens: defaultTokens, settings: { name: page.title, language: 'bg' } };
}

/**
 * Builds a site from a JSON file (a `Site` of @ssb/schema) or a fixture into a folder.
 * Returns the lines to print. Pictures are read from `--media <folder>` if given.
 */
export async function runCli(args: string[]): Promise<string[]> {
  const rest = [...args];
  const take = (flag: string) => {
    const index = rest.indexOf(flag);
    if (index < 0) return undefined;
    const [, value] = rest.splice(index, 2);
    if (!value) throw new Error(`${flag} needs a value.\n${usage}`);
    return value;
  };
  const fixture = take('--fixture');
  const mediaFolder = take('--media');
  const [input, output] = fixture ? [undefined, rest[0]] : rest;
  if (!output || (!fixture && !input)) throw new Error(usage);

  const site = fixture
    ? fixtureSite(fixture)
    : (JSON.parse(await readFile(input as string, 'utf8')) as Site);
  const built = await buildSite(site, {
    readMedia: mediaFolder
      ? (name) => readFile(join(mediaFolder, name)).catch(() => null)
      : undefined,
  });
  await writeSite(built, output);
  return [`Built ${built.files.size} files into ${output}`, ...built.warnings];
}
