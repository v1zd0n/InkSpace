import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { cornerSide, readLayout, shownSection, shownWidths, useDock } from './dockStore';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

// The painting needs a canvas, which the test browser has not.
let uninstall: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
});
afterEach(() => {
  uninstall();
  act(() => useDock.getState().moveAll('right'));
});

describe('cornerSide', () => {
  it('is the right column while it has a section, else the left one', () => {
    const sides = { blocks: 'right', sketch: 'right', paint: 'right', settings: 'right' } as const;
    expect(cornerSide(sides)).toBe('right');
    expect(cornerSide({ ...sides, blocks: 'left', sketch: 'left' })).toBe('right');
    expect(cornerSide({ blocks: 'left', sketch: 'left', paint: 'left', settings: 'left' })).toBe(
      'left',
    );
  });
});

describe('shownSection', () => {
  it('is the open section of a column when it is there, else its first, and none for none', () => {
    const sides = { paint: 'right', sketch: 'right', blocks: 'left', settings: 'right' } as const;
    expect(shownSection({ sides, open: { left: 'blocks', right: 'settings' } }, 'right')).toBe(
      'settings',
    );
    // The open one went to the other side: the first one here.
    expect(shownSection({ sides, open: { left: 'paint', right: 'blocks' } }, 'right')).toBe(
      'paint',
    );
    expect(shownSection({ sides, open: { left: 'paint', right: 'paint' } }, 'left')).toBe('blocks');
    const right = { paint: 'right', sketch: 'right', blocks: 'right', settings: 'right' } as const;
    expect(shownSection({ sides: right, open: { left: 'paint', right: 'paint' } }, 'left')).toBe(
      null,
    );
  });
});

describe('the sections beside the site', () => {
  it('reads the layout kept in the browser, and anything broken as everything on the right', () => {
    expect(readLayout(null).sides).toEqual({
      blocks: 'right',
      sketch: 'right',
      paint: 'right',
      settings: 'right',
    });
    // Painting is open to start with.
    expect(readLayout(null).open).toEqual({ left: 'paint', right: 'paint' });
    expect(
      readLayout('{"sides":{"paint":"left","blocks":"up"},"open":{"right":"settings","left":"x"}}'),
    ).toEqual({
      sides: { blocks: 'right', sketch: 'right', paint: 'left', settings: 'right' },
      open: { left: 'paint', right: 'settings' },
      widths: { left: 50, right: 50 },
      collapsed: { left: false, right: false },
    });
    expect(readLayout('not json').sides.paint).toBe('right');
    // Widths are kept within 15–80 % of the screen.
    expect(readLayout('{"widths":{"left":5,"right":95.4}}').widths).toEqual({
      left: 15,
      right: 80,
    });
  });

  it('starts the columns at half the screen, and leaves the site its share when both are there', () => {
    expect(shownWidths({ left: 50, right: 50 }, { left: false, right: true })).toEqual({
      left: 0,
      right: 50,
    });
    expect(shownWidths({ left: 50, right: 50 }, { left: true, right: true })).toEqual({
      left: 40,
      right: 40,
    });
    expect(shownWidths({ left: 20, right: 30 }, { left: true, right: true })).toEqual({
      left: 20,
      right: 30,
    });
  });

  it('starts painting, the section open beside its button, the buttons one under the other', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/edit');
    await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
    const buttons = [...document.querySelectorAll('.dock--right .dock-button')];
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Рисунка',
      'Скица',
      'Блокове',
      'Настройки',
    ]);
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    // Each button says which section it opens, and only the open one is there.
    expect(buttons[0]).toHaveAttribute(
      'aria-controls',
      screen.getByRole('complementary', { name: 'Рисунка' }).id,
    );
    expect(screen.getAllByRole('complementary')).toHaveLength(1);
  });

  it('works on the site by opening a section, and moves sections from side to side', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const blocks = screen.getByRole('button', { name: 'Блокове' });
    expect(blocks).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Скица' })).toHaveAttribute('aria-expanded', 'false');
    // No mode buttons any more: the sections are the way.
    expect(screen.queryByRole('group', { name: 'Режим' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Рисунка' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    const paint = screen.getByRole('complementary', { name: 'Рисунка' });
    expect(await within(paint).findByRole('radio', { name: 'Четка' })).toBeInTheDocument();
    expect(blocks).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Премести „Рисунка“ вляво' }));
    await waitFor(() => expect(liveText()).toBe('„Рисунка“ е вляво.'));
    expect(document.querySelector('.dock--left [data-section="paint"]')).not.toBeNull();
    expect(JSON.parse(window.localStorage.getItem('ssb.editor.dock')!).sides.paint).toBe('left');

    await user.click(screen.getByRole('button', { name: 'Всичко вляво' }));
    expect(document.querySelector('.dock--right')).toBeNull();
    expect(document.querySelectorAll('.dock--left .dock-section')).toHaveLength(4);

    // The settings open in place of the painting, which stays the way of working on the site.
    const settings = screen.getByRole('button', { name: 'Настройки' });
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Рисунка' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('tab', { name: 'Посетител' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('sets the width of a column with a slider, and folds it to its buttons', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const width = screen.getByRole('slider', { name: 'Ширина на дясната лента' });
    expect(width).toHaveValue('50');
    expect(width).toHaveAttribute('aria-valuetext', '50 % от екрана');

    // A native slider (the arrow keys, Home and End are the browser's own).
    fireEvent.change(width, { target: { value: '30' } });
    expect(useDock.getState().widths.right).toBe(30);
    expect(width).toHaveAttribute('aria-valuetext', '30 % от екрана');
    width.focus();

    // Enter on the slider folds the column; the site gets the whole screen.
    await user.keyboard('{Enter}');
    await waitFor(() => expect(liveText()).toMatch(/^Лентата е свита/));
    expect(
      screen.queryByRole('slider', { name: 'Ширина на дясната лента' }),
    ).not.toBeInTheDocument();
    // Folded, the buttons stay; one of them opens the column on its section.
    expect(screen.getByRole('button', { name: 'Блокове' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Рисунка' }));
    expect(useDock.getState().collapsed.right).toBe(false);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Рисунка' })).toHaveAttribute(
        'aria-expanded',
        'true',
      ),
    );
    act(() => useDock.getState().setWidth('right', 50));
  });
});
