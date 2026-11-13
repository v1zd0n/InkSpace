import { prepareAnnouncer } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { createBlock, createPage, defaultTokens } from '@ssb/schema';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useEditorStore } from '../editorStore';
import { siteReadiness } from './readiness';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

const good = createPage({
  id: 'home',
  title: 'Начало',
  seo: { description: 'Моят сайт' },
  children: [
    createBlock('navigation', { props: { links: 'Начало | /\nЗа нас | /za-nas/' } }),
    createBlock('section', {
      children: [createBlock('heading', { props: { text: 'Здравейте', level: 1 } })],
    }),
  ],
});
const about = createPage({
  id: 'about',
  slug: 'za-nas',
  title: 'За нас',
  seo: { description: 'За нас' },
  children: [
    createBlock('section', {
      children: [createBlock('heading', { props: { text: 'За нас', level: 1 } })],
    }),
  ],
});

describe('is the site ready', () => {
  it('finds nothing on a site that is ready', () => {
    expect(siteReadiness(defaultTokens, [good, about], registry, 'bg')).toEqual([]);
  });

  it('finds the blocks problems, empty pages, broken menu links and missing descriptions', () => {
    const broken = createPage({
      id: 'gallery',
      slug: 'galeria',
      title: 'Галерия',
      children: [
        createBlock('navigation', { id: 'nav', props: { links: 'Начало | /\nСтара | /stara/' } }),
        createBlock('section', {
          children: [createBlock('image', { id: 'img', props: { src: '/media/a.jpg', alt: '' } })],
        }),
      ],
    });
    const empty = createPage({
      id: 'empty',
      slug: 'prazna',
      title: 'Празна',
      seo: { description: 'x' },
      children: [createBlock('section')],
    });
    const found = siteReadiness(defaultTokens, [good, about, broken, empty], registry, 'bg');
    const kinds = found.map((problem) => `${problem.level}:${problem.kind}:${problem.pageId}`);
    expect(kinds).toContain('must:brokenLink:gallery');
    expect(kinds).toContain('must:emptyPage:empty');
    expect(kinds).toContain('should:noDescription:gallery');
    const alt = found.find((problem) => problem.blockId === 'img');
    expect(alt?.message).toMatch(/Опишете снимката/);
    expect(found.find((problem) => problem.kind === 'brokenLink')).toMatchObject({
      blockId: 'nav',
      detail: '/stara/',
    });
    // The important first.
    const levels = found.map((problem) => problem.level);
    expect(levels.indexOf('should')).toBeGreaterThan(levels.lastIndexOf('must'));
  });

  it('finds the theme colours that are hard to read', () => {
    const pale = {
      ...defaultTokens,
      colors: { ...defaultTokens.colors, text: '#dddddd' },
    };
    expect(siteReadiness(pale, [good], registry, 'bg')).toContainEqual(
      expect.objectContaining({ kind: 'contrast', level: 'must', detail: 'text' }),
    );
  });
});

describe('the check before publishing', () => {
  it('lists what it found, takes you to the block, or publishes anyway', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    // A heading that skips a level, on the page open now (not saved yet: the check sees it).
    const { page } = useEditorStore.getState();
    const section = page!.root.children.find((block) => block.type === 'section')!;
    act(() =>
      useEditorStore.getState().apply(
        [
          {
            type: 'insert',
            parentId: section.id,
            index: 0,
            block: createBlock('heading', { id: 'skip', props: { text: 'Подробно', level: 4 } }),
          },
        ],
        'test',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Публикувай' }));
    const dialog = await screen.findByRole('dialog', { name: 'Готов ли е сайтът?' });
    expect(within(dialog).getByRole('button', { name: 'Ще оправя първо' })).toHaveFocus();
    expect(within(dialog).getByText(/Заглавието е ниво 4/)).toBeVisible();

    const go = within(dialog).getAllByRole('button', { name: /^Към „/ })[0]!;
    await user.click(go);
    await waitFor(() => expect(useEditorStore.getState().selectedBlockId).toBe('skip'));
    await waitFor(() => expect(liveText()).toMatch(/с блока за оправяне/));

    await user.click(screen.getByRole('button', { name: 'Публикувай' }));
    const again = await screen.findByRole('dialog', { name: 'Готов ли е сайтът?' });
    await user.click(within(again).getByRole('button', { name: 'Публикувай въпреки това' }));
    expect(await screen.findByRole('dialog', { name: 'Сайтът е публикуван' })).toBeVisible();
  });
});
