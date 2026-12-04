import { newBlock } from '@ssb/blocks';
import { createPage, defaultTokens, type Site } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { firstPushMessage, markdownText, pushMessage, siteReadme } from './readme.js';

const site = (language = 'bg', title = 'Меню'): Site => ({
  settings: { name: 'Пекарна Роза', language },
  tokens: defaultTokens,
  pages: [
    createPage({
      id: 'home',
      slug: '',
      title: 'Начало',
      seo: { description: 'Топъл хляб | всяка сутрин' },
      children: [
        newBlock('section', {
          id: 's',
          children: [
            newBlock('heading', { id: 'h1', props: { text: 'Роза', level: 1 } }),
            newBlock('heading', { id: 'h2', props: { text: 'Нашият хляб', level: 2 } }),
          ],
        }),
      ],
    }),
    createPage({ id: 'menu', slug: 'menu', title, seo: { noindex: true }, children: [] }),
  ],
});

const facts = {
  repository: 'ana/pekarna-roza',
  branch: 'main',
  url: 'https://pekarna.inkspace.app/',
  pagesUrl: 'https://ana.github.io/pekarna-roza/',
  licence: 'mit' as const,
  files: ['index.html', 'menu/index.html', '404.html', 'fonts/a.woff2', 'fonts/b.woff2'],
};

describe('markdownText', () => {
  it('leaves nothing that would become formatting, HTML or a mention', () => {
    expect(markdownText('  a\n| <b> `x` @ana ')).toBe('a \\| \\<b\\> \\`x\\` \\@ana');
  });
});

describe('siteReadme', () => {
  it('tells about the site, its pages, design, files, running, publishing and the licence', () => {
    const text = siteReadme(site(), facts);
    expect(text).toMatch(/^# Пекарна Роза\n\n> Топъл хляб \\\| всяка сутрин\n\n\*\*Сайтът онлайн:/);
    expect(text).toContain('<https://pekarna.inkspace.app/>');
    expect(text).toContain('<https://ana.github.io/pekarna-roza/>');
    expect(text).toContain('| Начало | `/` | Топъл хляб \\| всяка сутрин<br>Нашият хляб |');
    expect(text).toContain('| Меню | `/menu/` | _не се показва в търсачките_ |');
    expect(text).toContain('- Заглавие: 2');
    expect(text).toContain(`| Основен | \`${defaultTokens.colors.primary}\` |`);
    expect(text).toMatch(/menu\/ +# страницата „Меню“/);
    expect(text.match(/fonts\/ +# шрифтове/g)).toHaveLength(1);
    expect(text).toContain('git clone https://github.com/ana/pekarna-roza.git');
    expect(text).toContain('Лиценз **MIT**');
    expect(text).toContain('[Как идват промените](#как-идват-промените)');
    // Every entry of the contents leads to a heading.
    for (const [, title] of text.matchAll(/^- \[(.+?)\]\(#/gm)) {
      expect(text).toContain(`\n## ${title}\n`);
    }
  });

  it('is in English for other languages, says the chosen licence and needs no addresses', () => {
    const text = siteReadme(site('en'), {
      ...facts,
      url: null,
      pagesUrl: null,
      licence: 'gpl-3.0',
    });
    expect(text).toContain('## How changes arrive');
    expect(text).toContain('The **GPL 3.0** licence');
    expect(text).not.toContain('The site online');
  });

  it('is the same every time, and no title can close its marks or its code block', () => {
    const tricky = site('bg', '``` <!-- inkspace:end -->');
    const text = siteReadme(tricky, facts);
    expect(text).toBe(siteReadme(tricky, facts));
    expect(text).not.toContain('<!--');
    expect(text.match(/^```/gm)).toHaveLength(4);
  });
});

describe('the commit messages', () => {
  const say = (changes: Partial<Parameters<typeof pushMessage>[1]>, language?: string) =>
    pushMessage(site(language), { added: [], changed: [], removed: [], ...changes });

  it('name the pages that changed', () => {
    expect(firstPushMessage(site())).toBe('Първа версия на „Пекарна Роза“');
    expect(say({ changed: ['index.html', 'menu/index.html', 'README.md'] })).toBe(
      'Обнови „Начало“ и „Меню“',
    );
    expect(say({ added: ['menu/index.html', 'media/a.webp'], removed: ['staro/index.html'] })).toBe(
      'Добави „Меню“; Махни „staro“; Добави картина',
    );
  });

  it('count when there are many, and say what else changed', () => {
    const many = ['a', 'b', 'c', 'd'].map((slug) => `${slug}/index.html`);
    expect(say({ changed: many })).toBe('Обнови 4 страници');
    expect(say({ changed: ['README.md'] })).toBe('Обнови README');
    expect(say({ changed: ['favicon.svg'] }, 'en')).toBe('Update the files of the site');
  });
});
