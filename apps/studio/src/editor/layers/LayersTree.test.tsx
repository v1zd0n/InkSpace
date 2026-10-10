import { defaultTokens, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editorStore';
import { useSelectionAnnouncements } from '../useSelectionAnnouncements';
import { LayersTree } from './LayersTree';

function Harness() {
  useSelectionAnnouncements();
  return <LayersTree />;
}

const item = (name: string | RegExp) => screen.getByRole('treeitem', { name });
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

const titleName = 'Заглавие, ниво 1: Блогът на Мария';
const introName = /^Текст: Здравейте! Аз съм Мария, учителка по история/;
const photoName = 'Снимка: Мария пред Античния театър в Пловдив';

beforeEach(() => {
  useEditorStore.getState().loadPage({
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

function setup() {
  const user = userEvent.setup();
  render(<Harness />);
  return user;
}

describe('LayersTree', () => {
  it('shows the blocks as a named tree, each read as a sentence', () => {
    setup();
    expect(screen.getByRole('tree', { name: 'Слоеве на страницата' })).toBeInTheDocument();
    const title = item(titleName);
    expect(title).toHaveAttribute('aria-level', '2');
    expect(title).toHaveAttribute('aria-posinset', '1');
    expect(title).toHaveAttribute('aria-setsize', '4');
    expect(item('Секция: Начало')).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps exactly one item in the Tab order', async () => {
    const user = setup();
    const items = screen.getAllByRole('treeitem');
    expect(items.filter((element) => element.tabIndex === 0)).toHaveLength(1);

    await user.tab();
    expect(item('Секция: Начало')).toHaveFocus();
  });

  it('moves with the arrow keys, Home and End', async () => {
    const user = setup();
    await user.tab();

    await user.keyboard('{ArrowDown}');
    expect(item(titleName)).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item(introName)).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(item(titleName)).toHaveFocus();

    await user.keyboard('{End}');
    expect(item('Бутон: Пишете ми')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item('Секция: Начало')).toHaveFocus();
  });

  it('closes and opens with Left and Right, and goes to the parent or the first child', async () => {
    const user = setup();
    await user.tab();
    const hero = item('Секция: Начало');

    await user.keyboard('{ArrowLeft}');
    expect(hero).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('treeitem', { name: titleName })).not.toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(hero).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowRight}');
    expect(item(titleName)).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(hero).toHaveFocus();
  });

  it('selects with Enter and says what was selected', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{Enter}');

    expect(item(titleName)).toHaveAttribute('aria-selected', 'true');
    expect(useEditorStore.getState().selectedBlockId).toBe('hero-title');
    await waitFor(() => expect(liveText()).toBe(`Избрано: ${titleName}`));
  });

  it('selects with a click and reports the block under the pointer', async () => {
    const user = setup();
    await user.click(item(photoName));
    expect(useEditorStore.getState().selectedBlockId).toBe('hero-photo');

    await user.hover(item(introName));
    expect(useEditorStore.getState().hoveredBlockId).toBe('hero-intro');
  });

  it('opens the parents of a block selected in the preview', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowLeft}');

    act(() => useEditorStore.getState().selectBlock('hero-photo'));

    expect(item('Секция: Начало')).toHaveAttribute('aria-expanded', 'true');
    expect(item(photoName)).toHaveAttribute('aria-selected', 'true');
    expect(item(photoName)).toHaveAttribute('tabindex', '0');
  });

  it('deletes after asking, then moves focus to the next block', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{ArrowDown}{Delete}');

    const dialog = screen.getByRole('alertdialog', { name: 'Да изтрия ли блока?' });
    expect(dialog).toHaveAccessibleDescription(
      /^„Текст: Здравейте! .*“ ще бъде изтрит заедно с всичко в него\.$/,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий' }));

    expect(screen.queryByRole('treeitem', { name: introName })).not.toBeInTheDocument();
    expect(findBlock(useEditorStore.getState().page!, 'hero-intro')).toBeUndefined();
    await waitFor(() => expect(item(photoName)).toHaveFocus());
    await waitFor(() => expect(liveText()).toMatch(/^Изтрито: Текст: Здравейте!/));
  });

  it('keeps the block when deleting is cancelled', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{Delete}');
    await user.click(screen.getByRole('button', { name: 'Отказ' }));

    expect(item(titleName)).toBeInTheDocument();
    expect(item(titleName)).toHaveFocus();
    expect(useEditorStore.getState().history.past).toHaveLength(0);
  });

  it('renames with F2, and Escape keeps the old name', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{F2}');

    const input = screen.getByRole('textbox', { name: 'Ново име на блока' });
    expect(input).toHaveFocus();
    await user.type(input, 'Главно заглавие{Enter}');

    const renamed = item('Заглавие, ниво 1 „Главно заглавие“: Блогът на Мария');
    expect(renamed).toHaveFocus();
    expect(findBlock(useEditorStore.getState().page!, 'hero-title')?.block.meta?.name).toBe(
      'Главно заглавие',
    );
    await waitFor(() => expect(liveText()).toBe('Новото име е „Главно заглавие“'));

    await user.keyboard('{F2}');
    await user.type(screen.getByRole('textbox', { name: 'Ново име на блока' }), 'Друго{Escape}');
    expect(item('Заглавие, ниво 1 „Главно заглавие“: Блогът на Мария')).toBeInTheDocument();
    expect(useEditorStore.getState().history.past).toHaveLength(1);
  });

  it('removes the name when it is renamed to nothing', async () => {
    const user = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{F2}');
    await user.type(screen.getByRole('textbox', { name: 'Ново име на блока' }), 'Х{Enter}');
    await user.keyboard('{F2}');
    await user.clear(screen.getByRole('textbox', { name: 'Ново име на блока' }));
    await user.keyboard('{Enter}');

    expect(item(titleName)).toBeInTheDocument();
    await waitFor(() => expect(liveText()).toBe('Името е премахнато'));
  });
});
