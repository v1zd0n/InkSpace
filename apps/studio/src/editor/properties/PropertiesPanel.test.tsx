import { newBlock, registry } from '@ssb/blocks';
import { createBlock, defaultTokens, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { SettingsPanel } from '../EditorPanels';
import { useEditorStore } from '../editorStore';
import { PropertiesPanel } from './PropertiesPanel';

const store = () => useEditorStore.getState();
const blockOf = (id: string) => findBlock(store().page!, id)!.block;
const lastStep = () => store().history.past.at(-1);
const group = (name: string) => screen.getByRole('group', { name });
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
  store().setDevice('desktop');
});

/** The settings panel with one block selected, as in the editor. */
function open(blockId: string) {
  const user = userEvent.setup();
  store().selectBlock(blockId);
  render(<SettingsPanel />);
  return user;
}

describe('PropertiesPanel', () => {
  it('shows the settings of the selected block in Content, Style and Advanced', () => {
    open('hero-title');
    expect(screen.getByText('Избран блок: Заглавие')).toBeInTheDocument();

    const content = group('Съдържание');
    expect(within(content).getByRole('textbox', { name: 'Текст' })).toHaveValue('Блогът на Мария');
    const level = within(content).getByRole('spinbutton', { name: 'Ниво' });
    expect(level).toHaveValue(1);
    expect(level).toHaveAccessibleDescription(
      'Ниво 1 е главното заглавие на страницата. Секциите са ниво 2.',
    );
    expect(within(content).getByRole('slider', { name: 'Ниво, плъзгач' })).toHaveValue('1');

    const style = group('Стил');
    expect(within(style).getByRole('group', { name: 'Цвят на текста' })).toBeInTheDocument();
    for (const name of ['Шрифт', 'Размер на текста', 'Дебелина на буквите', 'Подравняване']) {
      expect(within(style).getByRole('combobox', { name })).toBeInTheDocument();
    }
    expect(within(style).getByRole('switch', { name: 'Скрий в този изглед' })).not.toBeChecked();

    const advanced = group('Разширени');
    expect(within(advanced).getByRole('textbox', { name: 'Име в слоевете' })).toHaveValue('');
  });

  it('changes props with one updateProps operation per change', async () => {
    const user = open('hero-title');
    await user.type(screen.getByRole('textbox', { name: 'Текст' }), '!');

    expect(blockOf('hero-title').props.text).toBe('Блогът на Мария!');
    expect(lastStep()).toMatchObject({
      ops: [{ type: 'updateProps', id: 'hero-title', patch: { text: 'Блогът на Мария!' } }],
      label: 'промяна на „Текст“ в „Заглавие“',
    });
  });

  it('keeps invalid values out of the page and explains them next to the field', async () => {
    const user = open('hero-title');
    const text = screen.getByRole('textbox', { name: 'Текст' });
    await user.clear(text);

    expect(text).toHaveValue('');
    expect(text).toHaveAttribute('aria-invalid', 'true');
    expect(text).toHaveAccessibleDescription(
      'Полето не може да е празно. Страницата не е променена.',
    );
    expect(blockOf('hero-title').props.text).toBe('Блогът на Мария');
    await waitFor(() =>
      expect(liveText()).toBe('Полето не може да е празно. Страницата не е променена.'),
    );

    await user.type(text, 'Ново');
    expect(text).not.toHaveAttribute('aria-invalid');
    expect(blockOf('hero-title').props.text).toBe('Ново');
  });

  it('changes numbers with the number field and with the slider', async () => {
    const user = open('hero-title');
    const level = screen.getByRole('spinbutton', { name: 'Ниво' });
    await user.clear(level);
    expect(level).toHaveAccessibleDescription(/Въведете число\./);

    await user.type(level, '2');
    expect(blockOf('hero-title').props.level).toBe(2);

    fireEvent.change(level, { target: { value: '9' } });
    expect(level).toHaveAccessibleDescription(/Най-голямата позволена стойност е 6\./);
    expect(blockOf('hero-title').props.level).toBe(2);

    fireEvent.change(screen.getByRole('slider', { name: 'Ниво, плъзгач' }), {
      target: { value: '3' },
    });
    expect(blockOf('hero-title').props.level).toBe(3);
    expect(level).toHaveValue(3);
    expect(level).not.toHaveAttribute('aria-invalid');
  });

  it('chooses enum values by their names and switches booleans', async () => {
    const user = open('hero-cta');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Вид' }),
      'Второстепенен (с рамка)',
    );
    expect(blockOf('hero-cta').props.variant).toBe('secondary');

    const newTab = screen.getByRole('switch', { name: 'Отваряне в нов раздел' });
    await user.click(newTab);
    expect(newTab).toBeChecked();
    expect(blockOf('hero-cta').props.newTab).toBe(true);
  });

  it('refuses links that would not work on the site', () => {
    open('hero-cta');
    const href = screen.getByRole('textbox', { name: 'Адрес' });
    fireEvent.change(href, { target: { value: 'javascript:alert(1)' } });

    expect(href).toHaveAccessibleDescription(/Този адрес не може да се използва\./);
    expect(blockOf('hero-cta').props.href).toBe('/statii/rimskiyat-stadion');
  });

  it('removes optional props when their field is cleared', async () => {
    const user = open('footer');
    await user.clear(screen.getByRole('textbox', { name: 'Текст най-долу' }));
    expect(blockOf('footer').props).not.toHaveProperty('text');
    expect(lastStep()?.ops).toEqual([{ type: 'updateProps', id: 'footer', patch: { text: null } }]);
  });

  it('edits the style of the current view only', async () => {
    const user = open('hero-title');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Размер на текста' }), 'Голям');
    expect(blockOf('hero-title').style).toEqual({ base: { fontSize: 'lg' } });

    act(() => store().setDevice('phone'));
    expect(screen.getByText('Промените важат само за телефон.')).toBeInTheDocument();
    const size = screen.getByRole('combobox', { name: 'Размер на текста' });
    // Phones inherit the desktop size until they get their own; the empty choice says so.
    expect(size).toHaveDisplayValue('Като в изглед „Компютър“: Голям');
    expect(size).toHaveAccessibleDescription('Наследено от изглед „Компютър“.');

    await user.selectOptions(size, 'Малък');
    // The choice is said once it settles.
    await waitFor(() => expect(liveText()).toBe('„Размер на текста“ на „Заглавие“: Малък.'));
    expect(blockOf('hero-title').style).toEqual({
      base: { fontSize: 'lg' },
      mobile: { fontSize: 'sm' },
    });
    expect(lastStep()).toMatchObject({
      ops: [
        { type: 'updateStyle', id: 'hero-title', breakpoint: 'mobile', patch: { fontSize: 'sm' } },
      ],
      label: 'промяна на „Размер на текста“ в „Заглавие“ (Телефон)',
    });
  });

  it('resets a value of the tablet or phone view to the inherited one', async () => {
    const user = open('hero');
    act(() => store().setDevice('phone'));
    const space = screen.getByRole('combobox', { name: 'Разстояние отгоре и отдолу' });
    // The phone has its own spacing; the desktop one is what it would inherit.
    expect(space).toHaveDisplayValue('Стъпка 6 (2rem)');
    expect(
      within(space).getByRole('option', { name: 'Като в изглед „Компютър“: Стъпка 10 (6rem)' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Върни наследеното' }));
    expect(blockOf('hero').style.mobile).toBeUndefined();
    expect(space).toHaveFocus();
    expect(space).toHaveAccessibleDescription('Наследено от изглед „Компютър“.');
    await waitFor(() =>
      expect(liveText()).toBe('„Разстояние отгоре и отдолу“ отново е наследено.'),
    );
    expect(lastStep()?.ops).toEqual([
      { type: 'updateStyle', id: 'hero', breakpoint: 'mobile', patch: { paddingBlock: null } },
    ]);
  });

  it('offers no reset on the desktop view and where nothing is set', () => {
    open('hero');
    expect(screen.queryByRole('button', { name: 'Върни наследеното' })).toBeNull();
    act(() => store().setDevice('tablet'));
    expect(screen.queryByRole('button', { name: 'Върни наследеното' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Подравняване' })).toHaveDisplayValue(
      'Като в изглед „Компютър“: В средата',
    );
  });

  it('hides a block per view and stores nothing a view already inherits', async () => {
    const user = open('hero-photo');
    await user.click(screen.getByRole('switch', { name: 'Скрий в този изглед' }));
    expect(blockOf('hero-photo').style).toEqual({ base: { hidden: true } });

    act(() => store().setDevice('phone'));
    const hidden = screen.getByRole('switch', { name: 'Скрий в този изглед' });
    expect(hidden).toBeChecked();
    expect(hidden).toHaveAccessibleDescription(/Наследено от изглед „Компютър“\.$/);
    await user.click(hidden);
    expect(blockOf('hero-photo').style).toEqual({
      base: { hidden: true },
      mobile: { hidden: false },
    });
    await user.click(hidden);
    expect(blockOf('hero-photo').style).toEqual({ base: { hidden: true } });
  });

  it('picks a theme colour or an own colour, with the contrast in words', async () => {
    const user = open('hero-title');
    const colour = screen.getByRole('group', { name: 'Цвят на текста' });
    await user.click(within(colour).getByRole('radio', { name: 'Основен' }));
    expect(blockOf('hero-title').style.base?.color).toBe('token:primary');
    expect(
      within(colour).getByText(/^Контраст с фона: 6,\d+:1 – четим за всякакъв текст \(AA\)\.$/),
    ).toBeInTheDocument();

    await user.click(within(colour).getByRole('radio', { name: 'Свой цвят' }));
    fireEvent.change(within(colour).getByRole('textbox', { name: 'Код на цвета' }), {
      target: { value: '#777777' },
    });
    expect(blockOf('hero-title').style.base?.color).toBe('#777777');

    await user.click(within(colour).getByRole('button', { name: 'Поправи контраста' }));
    expect(blockOf('hero-title').style.base?.color).toBe('#747474');
    expect(lastStep()?.label).toBe('промяна на „Цвят на текста“ в „Заглавие“ (Компютър)');
  });

  it('chooses spacing from the theme scale', async () => {
    const user = open('hero');
    const space = screen.getByRole('combobox', { name: 'Разстояние отгоре и отдолу' });
    expect(space).toHaveDisplayValue('Стъпка 10 (6rem)');
    await user.selectOptions(space, 'Стъпка 4 (1rem)');
    expect(blockOf('hero').style.base?.paddingBlock).toBe('token:space-4');
    await user.selectOptions(space, 'По подразбиране');
    expect(blockOf('hero').style.base).not.toHaveProperty('paddingBlock');
  });

  it('renames the block in Advanced', async () => {
    const user = open('hero-title');
    const name = screen.getByRole('textbox', { name: 'Име в слоевете' });
    await user.type(name, 'Главно');
    expect(blockOf('hero-title').meta).toEqual({ name: 'Главно' });
    expect(screen.getByText('Избран блок: Главно')).toBeInTheDocument();

    await user.clear(name);
    expect(blockOf('hero-title').meta).toBeUndefined();
  });

  it('puts the section address in Advanced and explains wrong addresses', () => {
    open('latest');
    const anchor = within(group('Разширени')).getByRole('textbox', { name: 'Адрес на секцията' });
    expect(anchor).toHaveValue('statii');
    expect(
      within(group('Съдържание')).queryByRole('textbox', { name: 'Адрес на секцията' }),
    ).toBeNull();

    fireEvent.change(anchor, { target: { value: 'За мен' } });
    expect(anchor).toHaveAccessibleDescription(/Стойността не е в правилния вид\./);
    fireEvent.change(anchor, { target: { value: 'main' } });
    expect(anchor).toHaveAccessibleDescription(/Тази стойност не е позволена тук\./);
    expect(blockOf('latest').props.anchor).toBe('statii');
  });

  it('forgets an invalid value when the block changes elsewhere, e.g. after undo', async () => {
    const user = open('hero-title');
    const text = screen.getByRole('textbox', { name: 'Текст' });
    await user.clear(text);
    act(() =>
      store().apply([{ type: 'updateProps', id: 'hero-title', patch: { text: 'Друго' } }], 'тест'),
    );
    expect(text).toHaveValue('Друго');
    expect(text).not.toHaveAttribute('aria-invalid');
  });

  it('gives every control of every block an accessible name', () => {
    for (const definition of registry.all()) {
      const { unmount } = render(
        <PropertiesPanel block={newBlock(definition.type, { id: 'probe' })} />,
      );
      const controls = [...document.querySelectorAll('input, select, textarea')];
      expect(controls.length, definition.type).toBeGreaterThan(0);
      for (const control of controls) expect(control, definition.type).toHaveAccessibleName();
      unmount();
    }
  });

  it('says so for a block type it does not know, but can still rename it', () => {
    render(<PropertiesPanel block={createBlock('carousel', { id: 'probe' })} />);
    expect(
      screen.getByText('Този вид блок не е познат, затова настройките му не могат да се покажат.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Име в слоевете' })).toBeInTheDocument();
  });
});
