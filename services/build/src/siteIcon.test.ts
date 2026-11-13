import { newBlock } from '@ssb/blocks';
import { createPage, defaultTokens, type Site } from '@ssb/schema';
import { HtmlValidate } from 'html-validate';
import { describe, expect, it } from 'vitest';

import { buildSite } from './build.js';
import { notFoundPage } from './seo.js';
import {
  contrast,
  iconHead,
  initialColour,
  siteIconSvg,
  siteInitial,
  siteManifest,
} from './siteIcon.js';

const home = createPage({
  id: 'home',
  title: 'Начало',
  children: [
    newBlock('navigation', { id: 'menu', props: { links: 'Начало | /\nЗа нас | /za-nas/' } }),
    newBlock('section', {
      id: 'hero',
      children: [newBlock('heading', { id: 'title', props: { text: 'Хляб', level: 1 } })],
    }),
    newBlock('footer', { id: 'end', props: { text: '© Пекарна' } }),
  ],
});
const about = createPage({ id: 'about', slug: 'za-nas', title: 'За нас' });

const site = (name = 'пекарна „Слънце“', primary = '#1d4ed8'): Site => ({
  pages: [home, about],
  tokens: { ...defaultTokens, colors: { ...defaultTokens.colors, primary } },
  settings: { name, language: 'bg' },
});

const text = (value: string | Uint8Array | undefined) =>
  typeof value === 'string' ? value : new TextDecoder().decode(value);

describe('the icon of a site', () => {
  it('is the first letter or digit of the name, in capitals', () => {
    expect(siteInitial(site('пекарна'))).toBe('П');
    expect(siteInitial(site('„7 чудеса“'))).toBe('7');
    expect(siteInitial(site('***'))).toBe('•');
  });

  it('has the letter in the colour that reads better on the primary colour', () => {
    expect(initialColour(site('a', '#1d4ed8'))).toBe('#ffffff');
    expect(initialColour(site('a', '#ffd45a'))).toBe(defaultTokens.colors.text);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBe(1);
  });

  it('is a small SVG on the primary colour, with the name escaped', () => {
    const svg = siteIconSvg(site('<>'));
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('fill="#1d4ed8"');
    expect(svg).toContain('>•</text>');
    expect(siteIconSvg(site('a & b'))).toContain('>A</text>');
  });

  it('is named in every page with the manifest, or the site’s own picture is', () => {
    expect(iconHead(site())).toContain(
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    );
    expect(iconHead(site(), 'icon.png')).toContain('<link rel="icon" href="/media/icon.png">');
    const manifest = JSON.parse(siteManifest(site(), 'icon.png')) as {
      name: string;
      icons: { src: string }[];
    };
    expect(manifest.name).toBe('пекарна „Слънце“');
    expect(manifest.icons[0]!.src).toBe('/media/icon.png');
  });
});

describe('the built site', () => {
  it('has its made icon and manifest, and every page names them', async () => {
    const built = await buildSite(site());
    expect(text(built.files.get('favicon.svg'))).toContain('>П</text>');
    expect(JSON.parse(text(built.files.get('site.webmanifest')))).toMatchObject({
      name: 'пекарна „Слънце“',
      theme_color: '#1d4ed8',
    });
    for (const path of ['index.html', 'za-nas/index.html', '404.html']) {
      expect(text(built.files.get(path)), path).toContain('href="/favicon.svg"');
    }
  });

  it('uses its own icon instead, and takes the picture along', async () => {
    const built = await buildSite(site(), {
      icon: 'icon.png',
      readMedia: async (name) => (name === 'icon.png' ? new Uint8Array([1, 2, 3]) : null),
    });
    expect(built.files.has('favicon.svg')).toBe(false);
    expect(built.files.get('media/icon.png')).toEqual(new Uint8Array([1, 2, 3]));
    expect(text(built.files.get('index.html'))).toContain(
      '<link rel="icon" href="/media/icon.png">',
    );
  });
});

describe('the page for an unknown address', () => {
  it('has the menu and the footer of the home page, with ids of its own', () => {
    const page = notFoundPage('bg', home);
    const types = page.root.children.map((block) => block.type);
    expect(types).toEqual(['navigation', 'section', 'footer']);
    const ids: string[] = [];
    const walk = (block: (typeof page.root.children)[number]) => {
      ids.push(block.id);
      block.children.forEach(walk);
    };
    page.root.children.forEach(walk);
    expect(new Set(ids).size).toBe(ids.length);
    expect(page.root.children[0]!.id).not.toBe('menu');
    expect(notFoundPage('bg', home)).toEqual(page);
  });

  it('is a valid page with the site’s menu in the build', async () => {
    const built = await buildSite(site());
    const html = text(built.files.get('404.html'));
    expect(html).toContain('href="/za-nas/"');
    expect(html).toContain('© Пекарна');
    const report = await new HtmlValidate({
      extends: ['html-validate:recommended'],
      rules: { 'heading-level': 'off', 'doctype-style': ['error', { style: 'lowercase' }] },
    }).validateString(html);
    expect(report.valid).toBe(true);
  });
});
