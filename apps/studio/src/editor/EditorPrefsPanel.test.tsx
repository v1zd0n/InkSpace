import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { useDock } from './dock/dockStore';
import { useEditorPrefs } from './editorPrefs';

async function openEditorTab() {
  loginAsDemo();
  const rendered = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  await rendered.user.click(screen.getByRole('button', { name: 'Настройки' }));
  await rendered.user.click(screen.getByRole('tab', { name: 'Редактор' }));
  return rendered;
}

describe('the settings of the editor', () => {
  it('draw the editor at the chosen size, and keep it for the next time', async () => {
    const { user } = await openEditorTab();
    expect(document.documentElement.dataset.editorSize).toBe('small');
    await user.click(screen.getByRole('radio', { name: /Голям/ }));
    expect(document.documentElement.dataset.editorSize).toBe('large');
    expect(JSON.parse(localStorage.getItem('ssb.editor.prefs')!)).toMatchObject({
      size: 'large',
    });
  });

  it('choose where the editor opens, which side the sections are on, and the hints', async () => {
    const { user } = await openEditorTab();
    await user.click(screen.getByRole('radio', { name: 'Скица' }));
    expect(useEditorPrefs.getState().start).toBe('sketch');

    await user.click(screen.getByRole('radio', { name: 'Вляво от сайта' }));
    expect(Object.values(useDock.getState().sides).every((side) => side === 'left')).toBe(true);

    const hints = screen.getByRole('switch', { name: 'Подсказки под инструментите' });
    expect(hints).toBeChecked();
    await user.click(hints);
    expect(useEditorPrefs.getState().hints).toBe(false);
    expect(screen.getByRole('link', { name: 'Още настройки на сайта' })).toHaveAttribute(
      'href',
      '/p/demo-blog/manage',
    );
  });

  it('open the editor in the chosen way of working when the address names none', async () => {
    useEditorPrefs.getState().change({ start: 'blocks' });
    loginAsDemo();
    renderApp('/p/demo-blog/edit');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Блокове' })).toHaveAttribute(
        'aria-expanded',
        'true',
      ),
    );
  });
});

describe('the hints under the sketch tools', () => {
  it('say what the chosen tool does, and are gone when switched off', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=sketch');
    const tools = await screen.findByRole('group', { name: 'Инструмент' });
    await user.click(screen.getByRole('radio', { name: 'Гума' }));
    expect(tools).toHaveAccessibleDescription('Минете през линия или фигура, за да я изтриете.');

    useEditorPrefs.getState().change({ hints: false });
    await waitFor(() =>
      expect(screen.queryByText('Минете през линия или фигура, за да я изтриете.')).toBeNull(),
    );
    expect(tools).not.toHaveAccessibleDescription();
  });
});
