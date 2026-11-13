import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock, registry, renderDocument } from '@ssb/blocks';
import { createPage, defaultTokens, type Page, type Site } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { HtmlValidate } from 'html-validate';
import { afterEach, describe, expect, it } from 'vitest';

import { BuildError, buildSite, pagePath, writeSite } from './build.js';
import { seoHead } from './seo.js';
import { iconHead } from './siteIcon.js';

const settings = { name: 'Пекарна „Слънце“', language: 'bg' };

function page(id: string, slug: string, title: string, ...children: Page['root']['children']) {
  return createPage({ id, slug, title, children });
}

const home = page(
  'home',
  '',
  'Начало',
  newBlock('section', {
    id: 'hero',
    children: [
      newBlock('heading', { id: 'title', props: { text: 'Хляб с квас' } }),
      newBlock('image', {
        id: 'photo',
        props: { src: '/media/11111111-1111-4111-8111-111111111111.jpg', alt: 'Хляб' },
      }),
    ],
  }),
);
const about = page(
  'about',
  'za-nas',
  'За нас',
  newBlock('section', {
    id: 'story',
    children: [newBlock('heading', { id: 'about-title', props: { text: 'За нас' } })],
  }),
);

const site = (pages: Page[] = [home, about], tokens = defaultTokens): Site => ({
  pages,
  tokens,
  settings,
});

const text = (value: string | Uint8Array | undefined) =>
  typeof value === 'string' ? value : new TextDecoder().decode(value);

const validator = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: { 'heading-level': 'off', 'doctype-style': ['error', { style: 'lowercase' }] },
});

describe('pagePath', () => {
  it('puts the home page at index.html and others in a folder of their slug', () => {
    expect(pagePath('')).toBe('index.html');
    expect(pagePath('za-nas')).toBe('za-nas/index.html');
  });
});

describe('buildSite', () => {
  it('writes one HTML file per page, made by the same renderer as the preview', async () => {
    const built = await buildSite(site());
    expect([...built.files.keys()]).toEqual(
      expect.arrayContaining(['index.html', 'za-nas/index.html']),
    );
    const expected = renderDocument(home, {
      registry,
      tokens: defaultTokens,
      settings,
      mode: 'publish',
      head: `${seoHead(home, site())}
${iconHead(site())}`,
    });
    expect(text(built.files.get('index.html'))).toBe(expected);
    expect(text(built.files.get('za-nas/index.html'))).toContain('<title>За нас · Пекарна');
  });

  it('never adds the editor attributes', async () => {
    const built = await buildSite(site());
    expect(text(built.files.get('index.html'))).not.toContain('data-block-id');
  });

  it('builds valid HTML for every sample page', async () => {
    for (const [name, fixture] of Object.entries(fixtures)) {
      const built = await buildSite(site([fixture]));
      const report = await validator.validateString(text(built.files.get(pagePath(fixture.slug))));
      const problems = report.results.flatMap((result) =>
        result.messages.map((message) => `${message.ruleId}: ${message.message}`),
      );
      expect(problems, name).toEqual([]);
    }
  });

  it('copies the uploaded pictures the pages use into media/', async () => {
    const asked: string[] = [];
    const built = await buildSite(site(), {
      readMedia: async (name) => {
        asked.push(name);
        return new Uint8Array([1, 2, 3]);
      },
    });
    expect(asked).toEqual(['11111111-1111-4111-8111-111111111111.jpg']);
    expect(built.files.get('media/11111111-1111-4111-8111-111111111111.jpg')).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(built.warnings).toEqual([]);
  });

  it('warns about a picture that cannot be found, and still builds', async () => {
    const built = await buildSite(site(), { readMedia: async () => null });
    expect(built.warnings).toEqual([
      'Missing picture /media/11111111-1111-4111-8111-111111111111.jpg',
    ]);
    expect(built.files.has('index.html')).toBe(true);
  });

  it('ships the web fonts of the theme and nothing for system fonts', async () => {
    const systemOnly = await buildSite(site());
    expect([...systemOnly.files.keys()].some((path) => path.startsWith('fonts/'))).toBe(false);

    const withLora = await buildSite(
      site([home], { ...defaultTokens, fonts: { heading: 'lora', body: 'system-sans' } }),
    );
    const fontPaths = [...withLora.files.keys()].filter((path) => path.startsWith('fonts/'));
    expect(fontPaths).toEqual(expect.arrayContaining(['fonts/lora-cyrillic-400.woff2']));
    expect(fontPaths.every((path) => path.startsWith('fonts/lora-'))).toBe(true);
    const file = withLora.files.get('fonts/lora-cyrillic-400.woff2') as Uint8Array;
    // woff2 files start with "wOF2".
    expect(text(file.subarray(0, 4))).toBe('wOF2');
    const html = text(withLora.files.get('index.html'));
    expect(html).toContain("font-family: 'Lora'");
    expect(html).toContain('url("/fonts/lora-cyrillic-400.woff2")');
  });

  it('refuses a site that is not valid, and says why', async () => {
    const twoHomes = site([home, { ...about, slug: '' }]);
    await expect(buildSite(twoHomes)).rejects.toBeInstanceOf(BuildError);

    const unknownBlock = page('home', '', 'Начало', {
      ...newBlock('section', { id: 's' }),
      type: 'marquee',
    });
    const error = await buildSite(site([unknownBlock])).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).issues.join('\n')).toMatch(/home/);
  });
});

describe('writeSite', () => {
  let folder: string | undefined;
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  it('writes every file into a folder, ready to host', async () => {
    folder = await mkdtemp(join(tmpdir(), 'ssb-build-'));
    const built = await buildSite(site(), { readMedia: async () => new Uint8Array([9]) });
    await writeSite(built, folder);
    expect(await readFile(join(folder, 'index.html'), 'utf8')).toContain('<!doctype html>');
    expect(await readFile(join(folder, 'za-nas', 'index.html'), 'utf8')).toContain('За нас');
    expect(
      await readFile(join(folder, 'media', '11111111-1111-4111-8111-111111111111.jpg')),
    ).toEqual(Buffer.from([9]));
  });

  it('refuses paths that would leave the folder', async () => {
    folder = await mkdtemp(join(tmpdir(), 'ssb-build-'));
    const files = new Map([['../evil.html', 'x']]);
    await expect(writeSite({ files, warnings: [] }, folder)).rejects.toThrow(/outside/);
  });
});
