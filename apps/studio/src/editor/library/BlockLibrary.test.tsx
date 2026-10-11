import { defaultTokens, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editorStore';
import { BlockLibrary } from './BlockLibrary';

const store = () => useEditorStore.getState();
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

beforeEach(() => {
  store().loadPage({
    projectId: 'demo-blog',
    site: {
      settings: { name: 'Моят блог', language: 'bg' },
      tokens: defaultTokens,
      pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
    },
    page: fixtures.blogHome,
    version: 1,
  });
});

describe('BlockLibrary', () => {
  it('lists the blocks by kind, each with its name and what it is for', () => {
    render(<BlockLibrary />);
    const content = screen.getByRole('heading', { name: 'Съдържание' })
      .nextElementSibling as HTMLElement;
    for (const name of ['Бутон', 'Заглавие', 'Снимка', 'Текст']) {
      expect(within(content).getByRole('button', { name })).toBeInTheDocument();
    }
    const image = screen.getByRole('button', { name: 'Снимка' });
    expect(image).toHaveAccessibleDescription('Снимка или картинка с кратко описание.');
    expect(screen.getByRole('button', { name: 'Колони' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Колона' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Страница' })).toBeNull();
  });

  it('adds a block after the selected one as one undo step, selects it and says where it went', async () => {
    const user = userEvent.setup();
    store().selectBlock('hero-title');
    render(<BlockLibrary />);
    await user.click(screen.getByRole('button', { name: 'Текст' }));

    const hero = findBlock(store().page!, 'hero')!.block;
    expect(hero.children[1]?.type).toBe('text');
    expect(store().selectedBlockId).toBe(hero.children[1]?.id);
    expect(store().history.past).toHaveLength(1);
    expect(store().history.past[0]?.label).toBe('добавяне на „Текст“');
    await waitFor(() =>
      expect(liveText()).toBe(
        'Добавен: Текст: Напишете текста тук. Позиция 2 от 5 в „Секция: Начало“.',
      ),
    );
  });

  it('adds a new section with a heading at the end of the page, before the footer', async () => {
    const user = userEvent.setup();
    render(<BlockLibrary />);
    await user.click(screen.getByRole('button', { name: 'Секция' }));
    const root = store().page!.root;
    expect(root.children.map((child) => child.type)).toEqual([
      'section',
      'section',
      'section',
      'footer',
    ]);
    expect(root.children[2]?.children[0]?.type).toBe('heading');
  });
});
