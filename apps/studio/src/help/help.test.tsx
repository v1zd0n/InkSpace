import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import bg from '../i18n/locales/bg.json';
import en from '../i18n/locales/en.json';
import { renderApp } from '../test/renderApp';
import { helpArticle, helpArticles, searchArticles } from './articles';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('the articles of the help', () => {
  it('each have a title, a summary, keywords and sections, in Bulgarian and English', () => {
    for (const locale of [bg, en]) {
      for (const { id } of helpArticles) {
        const article = locale.help.articles[id];
        expect(article.title, id).not.toBe('');
        expect(article.summary, id).not.toBe('');
        expect(article.keywords, id).not.toBe('');
        const sections = Object.values(article.sections);
        expect(sections.length, id).toBeGreaterThan(0);
        for (const section of sections) {
          expect(section.title, id).not.toBe('');
          expect(section.text, id).not.toBe('');
        }
      }
      // The same sections in both languages.
      for (const { id } of helpArticles) {
        expect(Object.keys(locale.help.articles[id].sections)).toEqual(
          Object.keys(bg.help.articles[id].sections),
        );
      }
    }
  });

  it('are found by the start of every word, whatever the case and the quotes', () => {
    const textOf = (id: (typeof helpArticles)[number]['id']) =>
      `${bg.help.articles[id].title} ${bg.help.articles[id].keywords}`;
    expect(searchArticles('', textOf)).toHaveLength(helpArticles.length);
    expect(searchArticles('  ДОМЕЙН ', textOf).map((article) => article.id)).toEqual(['domain']);
    expect(searchArticles('„публик“', textOf).map((article) => article.id)).toContain('publish');
    expect(searchArticles('тема цветове', textOf).map((article) => article.id)).toEqual(['theme']);
    // Inside a word does not count: "мейн" is not the start of "домейн".
    expect(searchArticles('мейн', textOf)).toEqual([]);
  });

  it('are known by their id', () => {
    expect(helpArticle('pages')?.id).toBe('pages');
    expect(helpArticle('nothing')).toBeNull();
    expect(helpArticle(undefined)).toBeNull();
  });
});

describe('the help page', () => {
  it('lists the articles, searches them, says how many it found and opens one', async () => {
    prepareAnnouncer();
    const { user } = renderApp('/help');
    expect(await screen.findByRole('heading', { level: 1, name: 'Помощ' })).toBeVisible();
    const list = screen.getByRole('list', { name: 'Статии в помощта' });
    expect(within(list).getAllByRole('link')).toHaveLength(helpArticles.length);

    const search = within(screen.getByRole('search')).getByRole('searchbox', {
      name: 'Търсене в помощта',
    });
    await user.type(search, 'домейн');
    expect(within(list).getAllByRole('link')).toHaveLength(1);
    await waitFor(() => expect(liveText()).toBe('Намерена е 1 статия.'), { timeout: 2000 });

    await user.clear(search);
    await user.type(search, 'жираф');
    expect(
      screen.getByText('Няма статия за „жираф“. Опитайте с друга дума или вижте всички теми.'),
    ).toBeVisible();

    await user.clear(search);
    await user.click(screen.getByRole('link', { name: /^Собствен домейн/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Собствен домейн' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Три стъпки' })).toBeVisible();
    expect(document.title).toMatch(/^Собствен домейн – Помощ/);
    const more = screen.getByRole('navigation', { name: 'Още теми' });
    expect(within(more).getAllByRole('link')).toHaveLength(helpArticles.length - 1);

    await user.click(screen.getByRole('link', { name: 'Към всички статии' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Помощ' })).toBeVisible();
  });

  it('says so for an article that does not exist', async () => {
    renderApp('/help/nothing');
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Помощ');
  });

  it('is in the menu of every page', async () => {
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Меню на страницата' }));
    expect(screen.getByRole('link', { name: 'Помощ' })).toHaveAttribute('href', '/help');
  });
});
