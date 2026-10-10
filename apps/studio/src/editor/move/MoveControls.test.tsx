import { defaultTokens, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editorStore';
import { indicatorFor } from './MoveProvider';
import { MoveControls } from './MoveControls';

const store = () => useEditorStore.getState();
const childrenOf = (id: string) =>
  findBlock(store().page!, id)!.block.children.map((child) => child.id);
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

function setup(selected: string | null) {
  store().selectBlock(selected);
  const user = userEvent.setup();
  render(<MoveControls />);
  return user;
}

describe('MoveControls', () => {
  it('moves the selected block up and down, one undo step each', async () => {
    const user = setup('hero-intro');
    await user.click(screen.getByRole('button', { name: 'Премести нагоре' }));
    expect(childrenOf('hero')).toEqual(['hero-intro', 'hero-title', 'hero-photo', 'hero-cta']);
    await waitFor(() =>
      expect(liveText()).toMatch(
        /^Преместено: Текст: Здравейте! .*\. Позиция 1 от 4 в „Секция: Начало“\.$/,
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Премести надолу' }));
    expect(childrenOf('hero')).toEqual(['hero-title', 'hero-intro', 'hero-photo', 'hero-cta']);
    expect(store().history.past).toHaveLength(2);
    expect(store().history.past[1]?.ops).toEqual([
      { type: 'move', id: 'hero-intro', newParentId: 'hero', index: 1 },
    ]);
  });

  it('keeps a button that cannot act focusable, and says why', async () => {
    const user = setup('hero-title');
    const up = screen.getByRole('button', { name: 'Премести нагоре' });
    expect(up).toHaveAttribute('aria-disabled', 'true');
    await user.click(up);
    expect(up).toHaveFocus();
    expect(store().history.past).toHaveLength(0);
    await waitFor(() => expect(liveText()).toBe('Блокът вече е най-отгоре.'));
  });

  it('asks for a block first', async () => {
    const user = setup(null);
    await user.click(screen.getByRole('button', { name: 'Премести в…' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(liveText()).toBe('Първо изберете блок от слоевете.'));
  });

  it('moves anywhere the block may go with "Move to…"', async () => {
    const user = setup('hero-cta');
    const opener = screen.getByRole('button', { name: 'Премести в…' });
    await user.click(opener);

    const dialog = screen.getByRole('dialog', {
      name: 'Премести „Бутон: Прочетете последната статия“',
    });
    const where = within(dialog).getByRole('combobox', { name: 'Къде' });
    expect(where).toHaveFocus();
    expect(where).toHaveDisplayValue('Секция: Начало');
    await user.selectOptions(where, 'Долна част: © 2026 Мария Петрова');
    const position = within(dialog).getByRole('combobox', { name: 'Позиция' });
    expect(
      within(position)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['В началото', 'След „Бутон: Пишете ми“']);
    await user.selectOptions(position, 'След „Бутон: Пишете ми“');
    await user.click(within(dialog).getByRole('button', { name: 'Премести' }));

    expect(childrenOf('footer')).toEqual(['footer-mail', 'hero-cta']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('offers a column only places in columns, telling same-named blocks apart', async () => {
    const user = setup('post-1');
    await user.click(screen.getByRole('button', { name: 'Премести в…' }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(within(dialog).getByRole('combobox', { name: 'Къде' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Колони']);
    expect(
      within(within(dialog).getByRole('combobox', { name: 'Позиция' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['След „Колона, 2 от 3“', 'След „Колона, 3 от 3“']);
  });

  it('closes with Escape and changes nothing', async () => {
    const user = setup('hero-cta');
    await user.click(screen.getByRole('button', { name: 'Премести в…' }));
    // Browsers turn Escape into the dialog's cancel event; happy-dom does not, so send it.
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store().history.past).toHaveLength(0);
  });
});

describe('indicatorFor', () => {
  const target = {
    blockId: 'hero',
    zone: 'inside' as const,
    place: { parentId: 'hero', index: 0 },
  };

  it('shows the zone on the block under the pointer while dragging', () => {
    expect(indicatorFor({ activeId: 'x', target: { ...target, problem: null } }, 'hero')).toBe(
      'inside',
    );
    expect(indicatorFor({ activeId: 'x', target: { ...target, problem: null } }, 'other')).toBe(
      undefined,
    );
    expect(indicatorFor({ activeId: null, target: { ...target, problem: null } }, 'hero')).toBe(
      undefined,
    );
  });

  it('marks places a block may not go, but not the place it already is', () => {
    const notAllowed = {
      code: 'not-allowed' as const,
      type: 'column',
      parentType: 'section',
      allowedParents: ['columns'],
    };
    expect(
      indicatorFor({ activeId: 'x', target: { ...target, problem: notAllowed } }, 'hero'),
    ).toBe('invalid');
    expect(
      indicatorFor(
        { activeId: 'x', target: { ...target, problem: { code: 'same-place' } } },
        'hero',
      ),
    ).toBe(undefined);
  });
});
