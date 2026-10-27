import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { readLayout, useDock } from './dockStore';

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

describe('the sections beside the site', () => {
  it('reads the layout kept in the browser, and anything broken as everything on the right', () => {
    expect(readLayout(null).sides).toEqual({
      blocks: 'right',
      sketch: 'right',
      paint: 'right',
      settings: 'right',
    });
    expect(
      readLayout('{"sides":{"paint":"left","blocks":"up"},"folded":{"settings":true}}'),
    ).toEqual({
      sides: { blocks: 'right', sketch: 'right', paint: 'left', settings: 'right' },
      folded: { blocks: false, sketch: false, paint: false, settings: true },
    });
    expect(readLayout('not json').sides.paint).toBe('right');
  });

  it('works on the site by opening a section, and moves sections from side to side', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/p/demo-blog/edit');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const blocks = screen.getByRole('button', { name: 'Блокове' });
    expect(blocks).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Скица' })).toHaveAttribute('aria-expanded', 'false');
    // No mode buttons any more: the sections are the way.
    expect(screen.queryByRole('group', { name: 'Режим' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Рисунка' }));
    await waitFor(() => expect(router.state.location.search).toBe('?mode=paint'));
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

    // Folded to its title, and open again.
    const settings = screen.getByRole('button', { name: 'Настройки' });
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('tab', { name: 'Посетител' })).toBeInTheDocument();
  });
});
