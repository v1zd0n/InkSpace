import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { defaultTokens } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { afterEach, describe, expect, it } from 'vitest';

import { fixtureSite, runCli } from './cli.js';

describe('runCli', () => {
  let folder: string | undefined;
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  it('builds a sample page into a folder', async () => {
    folder = await mkdtemp(join(tmpdir(), 'ssb-cli-'));
    const lines = await runCli(['--fixture', 'smallBusiness', join(folder, 'out')]);
    expect(lines[0]).toMatch(/^Built \d+ files/);
    const html = await readFile(join(folder, 'out', 'index.html'), 'utf8');
    expect(html).toContain('Пекарна');
  });

  it('builds a site from a JSON file', async () => {
    folder = await mkdtemp(join(tmpdir(), 'ssb-cli-'));
    const siteFile = join(folder, 'site.json');
    await writeFile(
      siteFile,
      JSON.stringify({
        pages: [fixtures.portfolio],
        tokens: defaultTokens,
        settings: { name: 'Портфолио', language: 'bg' },
      }),
    );
    await runCli([siteFile, join(folder, 'out')]);
    const html = await readFile(join(folder, 'out', 'portfolio', 'index.html'), 'utf8');
    expect(html).toContain('<!doctype html>');
  });

  it('explains how to use it when something is missing', async () => {
    await expect(runCli([])).rejects.toThrow(/Usage/);
    await expect(runCli(['--fixture'])).rejects.toThrow(/needs a value/);
    expect(() => fixtureSite('nope')).toThrow(/Unknown fixture/);
  });
});
