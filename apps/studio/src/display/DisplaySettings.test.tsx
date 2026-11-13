import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { useDisplayStore } from './displayStore';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const root = () => document.documentElement;

async function openSettings(path = '/') {
  const result = renderApp(path);
  // On the start page the settings are in its menu, the pad of notes in the corner.
  if (path === '/') {
    await result.user.click(await screen.findByRole('button', { name: 'Меню на страницата' }));
  }
  const button = await screen.findByRole('button', { name: 'Достъпност' });
  await result.user.click(button);
  const dialog = screen.getByRole('dialog', { name: 'Настройки за достъпност' });
  return { ...result, button, dialog };
}

describe('the accessibility settings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('open from the menu, turn modes on at once and close with Escape', async () => {
    const { user, button, dialog } = await openSettings();

    const switches = within(dialog).getAllByRole('switch');
    expect(switches.map((item) => item.getAttribute('aria-describedby') !== null)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(switches[0]).toHaveFocus();
    expect(switches[0]).toHaveAccessibleName('Големи бутони и текст');
    expect(switches[0]).toHaveAccessibleDescription(/поне 48 точки/);

    await user.click(within(dialog).getByRole('switch', { name: 'Висок контраст' }));
    expect(root().dataset.contrast).toBe('high');
    await waitFor(() => expect(liveText()).toBe('„Висок контраст“ е включено.'));

    await user.click(within(dialog).getByRole('switch', { name: 'Големи бутони и текст' }));
    expect(root().dataset.targets).toBe('large');
    expect(useDisplayStore.getState().preferences).toMatchObject({
      highContrast: true,
      largeTargets: true,
    });

    // Escape makes the browser fire "cancel" on the dialog (happy-dom does not, so the test does).
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(dialog).not.toHaveAttribute('open');
    expect(button).toHaveFocus();
    // Only the settings closed: the menu they were opened from is still there.
    expect(screen.getByRole('dialog', { name: 'Меню' })).toHaveAttribute('open');
  });

  it('choose a light or dark theme, or the system one, and say it', async () => {
    loginAsDemo();
    const { user, dialog } = await openSettings('/p/demo-blog/edit?mode=blocks');
    const themes = within(dialog).getByRole('group', { name: 'Тема' });
    expect(within(themes).getByRole('radio', { name: 'Светла' })).toBeChecked();

    await user.click(within(themes).getByRole('radio', { name: 'Тъмна' }));
    expect(root().dataset.theme).toBe('dark');
    expect(useDisplayStore.getState().preferences.theme).toBe('dark');
    await waitFor(() => expect(liveText()).toBe('Тема: Тъмна.'));

    // The system is light here (matchMedia answers no).
    await user.click(within(themes).getByRole('radio', { name: 'Като системата' }));
    expect(root().dataset.theme).toBeUndefined();
    await user.click(within(themes).getByRole('radio', { name: 'Светла' }));
  });

  it('go back to the usual with one button and close with "Готово"', async () => {
    const { user, button, dialog } = await openSettings();
    await user.click(within(dialog).getByRole('switch', { name: 'Шрифт за по-лесно четене' }));
    expect(root().dataset.font).toBe('readable');

    await user.click(within(dialog).getByRole('button', { name: 'Върни обичайните' }));
    expect(root().dataset.font).toBeUndefined();
    expect(
      within(dialog).getByRole('switch', { name: 'Шрифт за по-лесно четене' }),
    ).not.toBeChecked();
    await waitFor(() =>
      expect(liveText()).toBe('Настройките за достъпност са върнати по подразбиране.'),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Готово' }));
    expect(dialog).not.toHaveAttribute('open');
    expect(button).toHaveFocus();
  });

  it('show a mode the system asks for as on, and say why it cannot be turned off here', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          media: query,
          matches: query === '(prefers-reduced-motion: reduce)',
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const { dialog } = await openSettings();

    const motion = within(dialog).getByRole('switch', { name: 'Без движение' });
    expect(motion).toBeChecked();
    expect(motion).toBeDisabled();
    expect(motion).toHaveAccessibleDescription(/устройството ви го иска/);
    expect(within(dialog).getByRole('switch', { name: 'Висок контраст' })).toBeEnabled();
  });

  it('change the texts of an open editor to plain language at once', async () => {
    loginAsDemo();
    const { user, dialog } = await openSettings('/p/demo-blog/edit?mode=blocks');
    expect(screen.getByRole('tab', { name: 'Слоеве' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('switch', { name: 'Прост език' }));
    await user.click(within(dialog).getByRole('button', { name: 'Готово' }));

    expect(await screen.findByRole('tab', { name: 'Какво има на страницата' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Пусни сайта в интернет' })).toBeInTheDocument();
  });
});
