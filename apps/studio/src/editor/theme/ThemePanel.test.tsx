import { defaultTokens } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editorStore';
import { ThemePanel } from './ThemePanel';
import { presets } from './themes';

const store = () => useEditorStore.getState();
const tokens = () => store().site!.tokens;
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
    siteVersion: 1,
  });
});

function setup() {
  const user = userEvent.setup();
  render(<ThemePanel />);
  return user;
}

describe('ThemePanel', () => {
  it('applies a ready-made theme in one click, as one undo step', async () => {
    const user = setup();
    const classic = screen.getByRole('button', { name: 'Класическа' });
    expect(classic).toHaveAttribute('aria-pressed', 'true');
    const high = screen.getByRole('button', { name: 'Висок контраст' });
    expect(high).toHaveAccessibleDescription(
      'Жълто и бяло върху черно, повече въздух. За хора със слабо зрение.',
    );

    await user.click(high);
    expect(tokens()).toEqual(presets.highContrast);
    expect(high).toHaveAttribute('aria-pressed', 'true');
    expect(classic).toHaveAttribute('aria-pressed', 'false');
    expect(store().history.past).toHaveLength(1);
    expect(store().history.past[0]).toMatchObject({
      scope: 'site',
      label: 'тема „Висок контраст“',
    });
    await waitFor(() => expect(liveText()).toBe('Приложена е темата „Висок контраст“.'));

    store().undo();
    expect(tokens()).toEqual(defaultTokens);
  });

  it('changes a colour with the colour picker and checks it against the background', async () => {
    const user = setup();
    await user.click(screen.getByText('Основен цвят: #1d4ed8'));
    const picker = screen.getByRole('group', { name: 'Основен цвят' });
    expect(within(picker).getByText(/^Контраст с фона: 6,\d+:1/)).toBeInTheDocument();

    fireEvent.change(within(picker).getByRole('textbox', { name: 'Код на цвета' }), {
      target: { value: '#7f7f7f' },
    });
    expect(tokens().colors.primary).toBe('#7f7f7f');
    expect(screen.getByText('Основен цвят: #7f7f7f')).toBeInTheDocument();
    expect(store().history.past[0]).toMatchObject({ label: 'промяна на цвят „Основен цвят“' });
    expect(
      screen.getByText('Основен цвят върху фона: 4:1, става само за голям текст.'),
    ).toBeInTheDocument();
  });

  it('says how readable every colour pair is, in words', () => {
    setup();
    const pairs = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(pairs.map((pair) => pair.textContent)).toEqual([
      'Текст върху фона: 16,91:1, чете се лесно.',
      'Основен цвят върху фона: 6,7:1, чете се лесно.',
      'Втори цвят върху фона: 5,47:1, чете се лесно.',
      'Акцент върху фона: 5,02:1, чете се лесно.',
      'Текст на основните бутони: 6,7:1, чете се лесно.',
    ]);
  });

  it('chooses fonts with Cyrillic, the spacing and the corners', async () => {
    const user = setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Шрифт за заглавията' }), 'Lora');
    expect(tokens().fonts).toEqual({ heading: 'lora', body: 'system-sans' });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Разстояния' }), 'Просторно');
    expect(tokens().spacing.unit).toBe(0.3);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Заобляне на ъглите' }), 'Силно');
    expect(tokens().radii).toEqual({ sm: 8, md: 16, lg: 24 });
    // Quick choices one after another: only the last one is said.
    await waitFor(() => expect(liveText()).toBe('Заобляне на ъглите на сайта: Силно.'));
    expect(store().history.past.map((step) => step.label)).toEqual([
      'промяна на „Шрифт за заглавията“',
      'промяна на разстоянията',
      'промяна на заоблянето',
    ]);
  });

  it('shows values that are not one of the choices as "own"', () => {
    store().applySite(
      [{ type: 'updateTokens', patch: { spacing: { unit: 0.5 }, radii: { sm: 1, md: 2, lg: 3 } } }],
      'вносна тема',
    );
    setup();
    expect(screen.getByRole('combobox', { name: 'Разстояния' })).toHaveDisplayValue(
      'Свое (0.5 rem)',
    );
    expect(screen.getByRole('combobox', { name: 'Заобляне на ъглите' })).toHaveDisplayValue(
      'Свое (1/2/3 px)',
    );
  });

  it('gives every control a name', () => {
    setup();
    for (const control of document.querySelectorAll('button, select, input, summary')) {
      expect(control).toHaveAccessibleName();
    }
  });
});
