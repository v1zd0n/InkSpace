import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePaintBridge } from '../paint/drawings/paintBridge';
import { installFakeCanvas } from '../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { presetLayout, readLayout, useDock } from './dock/dockStore';
import { useEditorStore } from './editorStore';
import { WorkspaceControls } from './WorkspaceControls';

afterEach(() => useDock.getState().reset());

describe('workspace layouts', () => {
  it('provides usable site, drawing and compact arrangements without replacing saved widths', () => {
    expect(presetLayout('site', 'paint')).toMatchObject({
      sides: { blocks: 'left', settings: 'right' },
      open: { left: 'blocks', right: 'settings' },
      collapsed: { left: false, right: false },
    });
    expect(presetLayout('draw', 'blocks')).toMatchObject({
      open: { left: 'paint', right: 'settings' },
      collapsed: { left: false, right: true },
    });
    expect(presetLayout('compact', 'sketch')).toMatchObject({
      sides: { paint: 'right', sketch: 'right', blocks: 'right', settings: 'right' },
      open: { right: 'sketch' },
      widths: { right: 30 },
    });
    expect(readLayout('{"widths":{"left":41,"right":53}}').widths).toEqual({ left: 41, right: 53 });
  });

  it('persists a chosen arrangement while focus stays temporary, and explicit tools exit focus', () => {
    const dock = useDock.getState();
    dock.applyPreset('draw', 'paint');
    const kept = localStorage.getItem('ssb.editor.dock');
    dock.setFocused(true);
    expect(localStorage.getItem('ssb.editor.dock')).toBe(kept);
    expect(JSON.parse(kept!)).not.toHaveProperty('focused');
    dock.show('settings');
    expect(useDock.getState().focused).toBe(false);
    dock.setFocused(true);
    dock.applyPreset('site', 'paint');
    expect(useDock.getState().focused).toBe(false);
    expect(readLayout(localStorage.getItem('ssb.editor.dock'))).toEqual(
      presetLayout('site', 'paint'),
    );
  });

  it('closes choices after selection, outside click or Escape and restores keyboard focus', async () => {
    const user = userEvent.setup();
    const onMode = vi.fn();
    render(
      <>
        <WorkspaceControls mode="sketch" onMode={onMode} />
        <button>Outside</button>
      </>,
    );
    const summary = screen.getByText('Подредба');
    const details = summary.closest('details')!;
    await user.click(summary);
    expect(details.open).toBe(true);
    await user.click(screen.getByRole('button', { name: /^За сайт/ }));
    expect(onMode).toHaveBeenLastCalledWith('blocks');
    expect(details.open).toBe(false);
    expect(summary).toHaveFocus();
    await user.click(summary);
    await user.click(screen.getByRole('button', { name: /^За рисуване/ }));
    expect(onMode).toHaveBeenLastCalledWith('paint');
    onMode.mockClear();
    await user.click(summary);
    await user.click(screen.getByRole('button', { name: /^Компактна/ }));
    expect(onMode).not.toHaveBeenCalled();
    await user.click(summary);
    await user.keyboard('{Escape}');
    expect(details.open).toBe(false);
    expect(summary).toHaveFocus();
    await user.click(summary);
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(details.open).toBe(false);
  });

  it('uses Shift+F and Escape without intercepting typing or an open dialog', async () => {
    const user = userEvent.setup();
    render(
      <>
        <WorkspaceControls mode="paint" />
        <input aria-label="Typing" />
      </>,
    );
    const focus = screen.getByRole('button', { name: 'Фокус' });
    await user.keyboard('{Shift>}f{/Shift}');
    expect(focus).toHaveAttribute('aria-pressed', 'true');
    expect(focus).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(focus).toHaveAttribute('aria-pressed', 'false');
    const input = screen.getByLabelText('Typing');
    await user.click(input);
    await user.keyboard('{Shift>}f{/Shift}');
    expect(useDock.getState().focused).toBe(false);
    const dialog = document.createElement('dialog');
    dialog.open = true;
    document.body.append(dialog);
    fireEvent.keyDown(window, { code: 'KeyF', shiftKey: true });
    expect(useDock.getState().focused).toBe(false);
    dialog.remove();
    await user.click(focus);
    expect(focus).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Покажи панелите' }));
    expect(useDock.getState().focused).toBe(false);
  });

  it('keeps the painting engine mounted and the layout and page history intact during focus', async () => {
    const uninstall = installFakeCanvas();
    try {
      loginAsDemo();
      const { user, router } = renderApp('/p/demo-blog/edit');
      await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
      await waitFor(() => expect(usePaintBridge.getState().engine).not.toBeNull());
      const engine = usePaintBridge.getState().engine;
      const history = useEditorStore.getState().history;
      const panel = screen.getByRole('complementary', { name: 'Рисунка' });
      act(() => useDock.getState().setWidth('right', 43));
      const kept = localStorage.getItem('ssb.editor.dock');
      await user.click(screen.getByRole('button', { name: 'Фокус' }));
      expect(panel.closest('.dock')).toHaveAttribute('hidden');
      expect(within(panel).getByRole('radio', { name: 'Четка', hidden: true })).toBeInTheDocument();
      expect(usePaintBridge.getState().engine).toBe(engine);
      await user.keyboard('{Escape}');
      expect(panel.closest('.dock')).not.toHaveAttribute('hidden');
      expect(localStorage.getItem('ssb.editor.dock')).toBe(kept);
      expect(router.state.location.search).toBe('');
      expect(useEditorStore.getState().history).toBe(history);
    } finally {
      uninstall();
    }
  });
});
