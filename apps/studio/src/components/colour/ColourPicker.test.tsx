import { defaultTokens } from '@ssb/schema';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ColourPicker, type ContrastPartner } from './ColourPicker';

const themeNames: Record<string, string> = {
  'token:primary': 'Основен',
  'token:text': 'Текст',
  'token:background': 'Фон',
};

function memoryStorage(recent: string[] = []) {
  const values = new Map([['ssb.recentColours', JSON.stringify(recent)]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    saved: () => JSON.parse(values.get('ssb.recentColours') ?? '[]') as string[],
  };
}

function Harness({
  initial,
  contrast,
  storage = memoryStorage(),
  onChange = () => {},
}: {
  initial: string | undefined;
  contrast?: ContrastPartner;
  storage?: ReturnType<typeof memoryStorage>;
  onChange?: (value: string | undefined) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <ColourPicker
      label="Цвят на текста"
      help="Цветът на буквите."
      value={value}
      fallback="#1a1d21"
      themeColours={['token:primary', 'token:text', 'token:background']}
      resolveToken={(ref) =>
        ref.startsWith('token:')
          ? defaultTokens.colors[ref.slice(6) as keyof typeof defaultTokens.colors]
          : undefined
      }
      themeLabel={(ref) => themeNames[ref] ?? ref}
      optional
      contrast={contrast}
      storage={storage}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const onWhite: ContrastPartner = { colour: '#ffffff', role: 'text' };
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

afterEach(() => {
  delete (globalThis as { EyeDropper?: unknown }).EyeDropper;
});

describe('ColourPicker', () => {
  it('is a named group of radio buttons: default, theme colours, recent, own colour', () => {
    render(<Harness initial={undefined} storage={memoryStorage(['#123456'])} />);
    const group = screen.getByRole('group', { name: 'Цвят на текста' });
    expect(group).toHaveAccessibleDescription('Цветът на буквите.');
    expect(within(group).getByRole('radio', { name: 'По подразбиране' })).toBeChecked();
    const theme = within(group).getByRole('group', { name: 'Цветове от темата' });
    expect(within(theme).getAllByRole('radio')).toHaveLength(3);
    for (const name of ['Основен', 'Текст', 'Фон']) {
      expect(within(theme).getByRole('radio', { name })).toBeInTheDocument();
    }
    const recent = within(group).getByRole('group', { name: 'Последно използвани' });
    expect(within(recent).getByRole('radio', { name: '#123456' })).toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: 'Свой цвят' })).toBeInTheDocument();
  });

  it('chooses theme and recent colours, and goes back to the default', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness initial={undefined} storage={memoryStorage(['#123456'])} onChange={onChange} />,
    );

    await user.click(screen.getByRole('radio', { name: 'Основен' }));
    expect(onChange).toHaveBeenLastCalledWith('token:primary');
    await user.click(screen.getByRole('radio', { name: '#123456' }));
    expect(onChange).toHaveBeenLastCalledWith('#123456');
    await user.click(screen.getByRole('radio', { name: 'По подразбиране' }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('moves between the choices with the arrow keys', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial="token:primary" onChange={onChange} />);
    screen.getByRole('radio', { name: 'Основен' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Текст' })).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('token:text');
  });

  it('opens the own colour with a picker area and synced hex, RGB and HSL fields', async () => {
    const user = userEvent.setup();
    render(<Harness initial="token:primary" />);
    await user.click(screen.getByRole('radio', { name: 'Свой цвят' }));

    // The sliders of the picker area are named in the studio language.
    expect(screen.getByRole('slider', { name: 'Наситеност и яркост' })).toHaveAttribute(
      'aria-valuetext',
      'Цвят #1d4ed8',
    );
    expect(screen.getByRole('slider', { name: 'Оттенък' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Код на цвета' })).toHaveValue('#1d4ed8');
    expect(screen.getByRole('spinbutton', { name: 'Червено (0–255)' })).toHaveValue(29);
    expect(screen.getByRole('spinbutton', { name: 'Синьо (0–255)' })).toHaveValue(216);

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Червено (0–255)' }), {
      target: { value: '255' },
    });
    expect(screen.getByRole('textbox', { name: 'Код на цвета' })).toHaveValue('#ff4ed8');
    expect(screen.getByRole('radio', { name: 'Свой цвят' })).toBeChecked();

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Светлина (0–100 %)' }), {
      target: { value: '0' },
    });
    expect(screen.getByRole('textbox', { name: 'Код на цвета' })).toHaveValue('#000000');
  });

  it('keeps the last valid colour when a code is wrong, and says why', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial="#112233" onChange={onChange} />);
    const hex = screen.getByRole('textbox', { name: 'Код на цвета' });

    await user.clear(hex);
    await user.type(hex, '#12');
    expect(hex).toHaveAttribute('aria-invalid', 'true');
    expect(hex).toHaveAccessibleDescription(
      'Например #1d4ed8. Въведете код като #1d4ed8. Остава последният верен цвят.',
    );
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(liveText()).toBe('Въведете код като #1d4ed8. Остава последният верен цвят.'),
    );

    await user.type(hex, '3');
    expect(onChange).toHaveBeenLastCalledWith('#112233');

    const red = screen.getByRole('spinbutton', { name: 'Червено (0–255)' });
    fireEvent.change(red, { target: { value: '300' } });
    expect(red).toHaveAccessibleDescription(
      'Въведете цяло число от 0 до 255. Остава последният верен цвят.',
    );
  });

  it('changes the colour from the picker area with the keyboard', async () => {
    const onChange = vi.fn();
    render(<Harness initial="#1d4ed8" onChange={onChange} />);
    // react-colorful reads keyCode, which simulated keys in happy-dom lack; Playwright uses real keys.
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Оттенък' }), {
      key: 'ArrowRight',
      keyCode: 39,
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0]).toMatch(/^#[0-9a-f]{6}$/);
    expect(onChange.mock.lastCall?.[0]).not.toBe('#1d4ed8');
  });

  it('remembers an own colour when focus leaves it', async () => {
    const storage = memoryStorage();
    const user = userEvent.setup();
    render(
      <>
        <Harness initial="#1d4ed8" storage={storage} />
        <button type="button">След</button>
      </>,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Код на цвета' }), {
      target: { value: '#00ff00' },
    });
    screen.getByRole('textbox', { name: 'Код на цвета' }).focus();
    await user.click(screen.getByRole('button', { name: 'След' }));
    expect(storage.saved()).toEqual(['#00ff00']);
  });

  it('shows the contrast in words and fixes it while keeping the hue', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial="#777777" contrast={onWhite} onChange={onChange} />);
    expect(
      screen.getByText(
        'Контраст с фона: 4,47:1 – само за голям текст. За обикновен текст трябват поне 4,5:1.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Поправи контраста' }));
    expect(onChange).toHaveBeenLastCalledWith('#747474');
    expect(
      screen.getByText('Контраст с фона: 4,67:1 – четим за всякакъв текст (AA).'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Поправи контраста' })).toBeNull();
    await waitFor(() => expect(liveText()).toBe('Контрастът е поправен: 4,67:1.'));
  });

  it('warns once when a change makes the text hard to read', async () => {
    const user = userEvent.setup();
    render(<Harness initial="token:text" contrast={onWhite} />);
    expect(screen.getByText(/четим за всякакъв текст/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Фон' }));
    expect(
      screen.getByText(
        'Контраст с фона: 1:1 – недостатъчен. Трябват поне 4,5:1 за обикновен и 3:1 за голям текст.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(liveText()).toBe('Внимание: контрастът е само 1:1.'));
  });

  it('checks a background against the text on it', () => {
    render(<Harness initial="#000000" contrast={{ colour: '#ffffff', role: 'background' }} />);
    expect(
      screen.getByText('Контраст с текста: 21:1 – четим за всякакъв текст (AA).'),
    ).toBeInTheDocument();
  });

  it('offers the eyedropper only where the browser has it', async () => {
    const { unmount } = render(<Harness initial="#112233" />);
    expect(screen.queryByRole('button', { name: 'Вземи цвят от екрана' })).toBeNull();
    unmount();

    (globalThis as { EyeDropper?: unknown }).EyeDropper = class {
      open() {
        return Promise.resolve({ sRGBHex: '#abcdef' });
      }
    };
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial="#112233" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Вземи цвят от екрана' }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('#abcdef'));
  });

  it('follows changes from elsewhere, e.g. undo', () => {
    function Outside() {
      const [value, setValue] = useState<string | undefined>('#123456');
      return (
        <>
          <button type="button" onClick={() => setValue('token:primary')}>
            Отмени
          </button>
          <ColourPicker
            label="Цвят"
            value={value}
            fallback="#000000"
            themeColours={['token:primary']}
            resolveToken={() => '#1d4ed8'}
            themeLabel={() => 'Основен'}
            optional={false}
            storage={null}
            onChange={setValue}
          />
        </>
      );
    }
    render(<Outside />);
    expect(screen.getByRole('radio', { name: 'Свой цвят' })).toBeChecked();
    act(() => screen.getByRole('button', { name: 'Отмени' }).click());
    expect(screen.getByRole('radio', { name: 'Основен' })).toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Код на цвета' })).toBeNull();
  });
});
