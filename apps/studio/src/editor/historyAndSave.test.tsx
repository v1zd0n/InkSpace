import { findBlock } from '@ssb/schema';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb } from '../test/server';
import { useEditorStore } from './editorStore';
import { historyShortcut } from './useHistory';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const titleText = () => findBlock(useEditorStore.getState().page!, 'hero-title')?.block.props.text;
const key = (code: string, extra: Partial<KeyboardEvent> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
});

describe('historyShortcut', () => {
  it('knows undo and redo on Windows, Linux and Mac', () => {
    expect(historyShortcut(key('KeyZ', { ctrlKey: true }))).toBe('undo');
    expect(historyShortcut(key('KeyZ', { metaKey: true }))).toBe('undo');
    expect(historyShortcut(key('KeyZ', { ctrlKey: true, shiftKey: true }))).toBe('redo');
    expect(historyShortcut(key('KeyZ', { metaKey: true, shiftKey: true }))).toBe('redo');
    expect(historyShortcut(key('KeyY', { ctrlKey: true }))).toBe('redo');
  });

  it('ignores other keys and Alt combinations', () => {
    expect(historyShortcut(key('KeyZ'))).toBeNull();
    expect(historyShortcut(key('KeyZ', { ctrlKey: true, altKey: true }))).toBeNull();
    expect(historyShortcut(key('KeyX', { ctrlKey: true }))).toBeNull();
    expect(historyShortcut(key('KeyY', { metaKey: true }))).toBeNull();
  });
});

async function openEditorWithTitleSelected() {
  loginAsDemo();
  const { user } = renderApp('/p/demo-blog/edit');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  act(() => useEditorStore.getState().selectBlock('hero-title'));
  const settings = screen.getByRole('complementary', { name: 'Настройки' });
  // On a busy machine the panel can take a moment to show the selected block's fields.
  return { user, text: await within(settings).findByRole('textbox', { name: 'Текст' }) };
}

describe('undo, redo and saving in the editor', () => {
  it('undoes a whole typed word with Ctrl+Z and redoes it with Ctrl+Shift+Z', async () => {
    const { user, text } = await openEditorWithTitleSelected();
    // Typing counts as quick (100 ms between changes) however busy the test machine is.
    let clock = Date.now();
    const now = vi.spyOn(Date, 'now').mockImplementation(() => (clock += 100));
    await user.type(text, ' днес');
    now.mockRestore();
    expect(titleText()).toBe('Блогът на Мария днес');

    fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', ctrlKey: true });
    expect(titleText()).toBe('Блогът на Мария');
    expect(text).toHaveValue('Блогът на Мария');
    await waitFor(() => expect(liveText()).toBe('Отменено: промяна на „Текст“ в „Заглавие“'));

    fireEvent.keyDown(window, { code: 'KeyZ', key: 'Z', ctrlKey: true, shiftKey: true });
    expect(titleText()).toBe('Блогът на Мария днес');
    await waitFor(() => expect(liveText()).toBe('Повторено: промяна на „Текст“ в „Заглавие“'));
  });

  it('undoes with the toolbar button, which says when there is nothing left', async () => {
    const { user, text } = await openEditorWithTitleSelected();
    await user.type(text, '!');
    const undo = screen.getByRole('button', { name: 'Отмени' });
    expect(undo).not.toHaveAttribute('aria-disabled');

    await user.click(undo);
    expect(titleText()).toBe('Блогът на Мария');
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    expect(undo).toHaveFocus();

    await user.click(undo);
    await waitFor(() => expect(liveText()).toBe('Няма какво да се отмени.'));
  });

  it('saves on its own after a pause and says so in words', async () => {
    const { user, text } = await openEditorWithTitleSelected();
    const banner = screen.getByRole('banner');
    expect(within(banner).getByText('Всичко е записано.')).toBeInTheDocument();

    await user.type(text, '!');
    expect(within(banner).getByText('Има незаписани промени.')).toBeInTheDocument();

    await waitFor(() => expect(within(banner).getByText('Всичко е записано.')).toBeInTheDocument());
    const user0 = mockDb.findUserByEmail('demo@primer.bg')!;
    const saved = mockDb.getPage(user0.id, 'demo-blog', 'blog-home');
    expect(findBlock(saved!.page, 'hero-title')?.block.props.text).toBe('Блогът на Мария!');
    expect(saved!.version).toBe(2);
    expect(useEditorStore.getState().pageVersion).toBe(2);
  });
});
