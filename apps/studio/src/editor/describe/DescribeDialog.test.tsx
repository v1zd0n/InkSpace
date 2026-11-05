import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl } from '../../api/client';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { readChoices, useDescribeStore } from './describeStore';

/** The system's voice, driven by the test. */
class FakeUtterance {
  lang = '';
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

const synthesis = {
  voices: [{ lang: 'bg-BG', name: 'Български' }],
  getVoices: () => synthesis.voices,
  speak: vi.fn<(utterance: FakeUtterance) => void>(),
  cancel: vi.fn(),
};

const said = () => synthesis.speak.mock.calls.map(([utterance]) => utterance);
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  return result;
}

const dialog = () => screen.getByRole('dialog', { name: 'Описание на страницата' });

describe('"Опиши страницата" in the editor', () => {
  beforeEach(() => {
    synthesis.voices = [{ lang: 'bg-BG', name: 'Български' }];
    synthesis.speak.mockClear();
    synthesis.cancel.mockClear();
    Object.assign(window, { speechSynthesis: synthesis, SpeechSynthesisUtterance: FakeUtterance });
  });
  afterEach(() => {
    const win = window as unknown as Record<string, unknown>;
    delete win.speechSynthesis;
    delete win.SpeechSynthesisUtterance;
  });

  it('opens with Alt+O, describes the page and closes with Escape', async () => {
    const { user } = await openEditor();
    const button = screen.getByRole('button', { name: 'Опиши страницата' });
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Alt+O');

    await user.keyboard('{Alt>}o{/Alt}');
    expect(await screen.findByRole('dialog', { name: 'Описание на страницата' })).toBeVisible();
    expect(dialog()).toHaveAccessibleDescription(
      /^Страницата „Блогът на Мария“ има 3 части: секция „Начало“, секция „Последни статии“ и долна част „© 2026 Мария Петрова“\. На нея има 5 заглавия/,
    );
    const short = screen.getByRole('radio', { name: 'Кратко' });
    expect(short).toBeChecked();
    expect(short).toHaveFocus();

    fireEvent(dialog(), new Event('cancel'));
    await waitFor(() => expect(useDescribeStore.getState().open).toBe(false));
  });

  it('says every part when asked for details, and remembers the choice', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(within(dialog()).getByRole('radio', { name: 'Подробно' }));

    expect(within(dialog()).getByText(/^Част 3 от 3: долна част/)).toBeInTheDocument();
    await waitFor(() => expect(liveText()).toMatch(/Част 1 от 3: секция „Начало“/));
    expect(readChoices().level).toBe('detailed');

    await user.click(within(dialog()).getByRole('button', { name: 'Затвори' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Опиши страницата' })).toHaveFocus(),
    );
  });

  it('reads the description aloud with the system voice, and stops', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Прочети на глас' }));

    expect(
      said()
        .map((utterance) => utterance.text)
        .join(' '),
    ).toMatch(/^Страницата „Блогът на Мария“ има 3 части/);
    expect(said()[0]).toMatchObject({ lang: 'bg-BG' });
    const stop = within(dialog()).getByRole('button', { name: 'Спри четенето' });
    act(() => said().at(-1)!.onend?.());
    expect(within(dialog()).getByRole('button', { name: 'Прочети на глас' })).toBe(stop);

    await user.click(stop);
    synthesis.cancel.mockClear();
    await user.click(within(dialog()).getByRole('button', { name: 'Спри четенето' }));
    expect(synthesis.cancel).toHaveBeenCalled();
    expect(within(dialog()).getByRole('button', { name: 'Прочети на глас' })).toBeVisible();
  });

  it('says when the device has no voice for the language', async () => {
    synthesis.voices = [];
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Прочети на глас' }));
    expect(within(dialog()).getByText(/няма глас за този език/)).toBeVisible();
    await waitFor(() => expect(liveText()).toMatch(/няма глас за този език/));
  });

  it('reads aloud as soon as it opens, when people chose that', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(
      within(dialog()).getByRole('switch', { name: 'Чети на глас веднага щом се отвори' }),
    );
    await user.click(within(dialog()).getByRole('button', { name: 'Затвори' }));
    expect(synthesis.speak).not.toHaveBeenCalled();

    await user.keyboard('{Alt>}o{/Alt}');
    await waitFor(() => expect(synthesis.speak).toHaveBeenCalled());
    // The voice reads it, so the screen reader is not given the same text as well.
    expect(dialog()).not.toHaveAttribute('aria-describedby');
  });

  it('rewrites it in more natural words when asked', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(
      within(dialog()).getByRole('switch', { name: 'По-естествен език (с изкуствен интелект)' }),
    );

    expect(
      await within(dialog()).findByText(/^„Блогът на Мария“ се състои от 3 части/),
    ).toBeInTheDocument();
    expect(within(dialog()).getByText(/^Пренаписано от изкуствен интелект\./)).toBeVisible();
    await waitFor(() => expect(liveText()).toMatch(/^„Блогът на Мария“ се състои от 3 части/));
    expect(readChoices().natural).toBe(true);

    await user.click(within(dialog()).getByRole('radio', { name: 'Подробно' }));
    expect(await within(dialog()).findByText(/^Третата част е долна част/)).toBeInTheDocument();
  });

  it('keeps the plain description when the AI does not answer or there is no connection', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/describe'), () =>
        HttpResponse.json({ code: 'assistant_unavailable', message: 'down' }, { status: 503 }),
      ),
    );
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(
      within(dialog()).getByRole('switch', { name: 'По-естествен език (с изкуствен интелект)' }),
    );
    expect(await within(dialog()).findByText(/^Изкуственият интелект не отговори\./)).toBeVisible();
    expect(within(dialog()).getByText(/^Страницата „Блогът на Мария“ има 3 части/)).toBeVisible();

    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    await user.click(within(dialog()).getByRole('radio', { name: 'Подробно' }));
    expect(within(dialog()).getByText(/^Няма връзка с интернет/)).toBeVisible();
    online.mockRestore();
  });

  it('copies the description', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const { user } = await openEditor();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await user.click(screen.getByRole('button', { name: 'Опиши страницата' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Копирай' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^Страницата „Блогът на Мария“/));
    expect(within(dialog()).getByText('Описанието е копирано.')).toBeVisible();
  });
});
