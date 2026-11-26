import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { sendFeedback } from '../api/feedback';
import { renderApp } from '../test/renderApp';
import { apiUrl } from '../api/client';
import { mockDb, server } from '../test/server';
import { reportProblems } from './AccessibilityPage';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('reportProblems', () => {
  it('needs words about what happened and a real email when one is given', () => {
    expect(reportProblems('  ', '')).toEqual({ message: 'statement.report.errors.message' });
    expect(reportProblems('Не чувам бутона', 'не-имейл')).toEqual({
      email: 'statement.report.errors.email',
    });
    expect(reportProblems('Не чувам бутона', '')).toEqual({});
    expect(reportProblems('Не чувам бутона', 'ani@primer.bg')).toEqual({});
  });
});

describe('the accessibility statement', () => {
  it('is open to everyone and says what works, what does not yet and how it is checked', async () => {
    renderApp('/accessibility');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Декларация за достъпност' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Декларация за достъпност · InkSpace'));
    for (const name of [
      'Към какво се стремим',
      'Доколко отговаряме',
      'Какво можете да настроите',
      'Клавиши в редактора',
      'Как проверяваме',
      'Съобщете за проблем',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    const keys = screen.getByRole('table', { name: 'Клавиши в редактора и какво правят' });
    expect(within(keys).getByRole('rowheader', { name: 'Ctrl+Z' })).toBeInTheDocument();
    expect(
      within(keys).getByRole('row', { name: /^Alt\+O Описва страницата/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/20 октомври 2026/)).toBeInTheDocument();
  });

  it('sends a report and says so; an empty report asks for words first', async () => {
    const { user } = renderApp('/accessibility');
    const message = await screen.findByRole('textbox', { name: 'Какво се случи?' });

    await user.click(screen.getByRole('button', { name: 'Изпрати' }));
    expect(message).toHaveAttribute('aria-invalid', 'true');
    expect(message).toHaveAccessibleDescription(/Напишете какво се случи\./);
    expect(message).toHaveFocus();

    await user.type(message, 'Бутонът „Приеми“ не се чува.');
    await user.type(
      screen.getByRole('textbox', { name: 'Помощна технология (по желание)' }),
      'NVDA',
    );
    const email = screen.getByRole('textbox', { name: 'Имейл за отговор (по желание)' });
    await user.type(email, 'не-имейл');
    await user.click(screen.getByRole('button', { name: 'Изпрати' }));
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(/или оставете полето празно/);

    await user.clear(email);
    await user.click(screen.getByRole('button', { name: 'Изпрати' }));
    // On the page (the same words also reach the live region a moment later, for screen readers).
    expect(
      await screen.findByText('Благодарим! Съобщението е изпратено.', {
        ignore: 'script, style, #ssb-live-polite',
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(liveText()).toBe('Благодарим! Съобщението е изпратено.'));
    expect(message).toHaveValue('');
    expect(mockDb.listFeedback()).toMatchObject([
      {
        kind: 'accessibility',
        message: 'Бутонът „Приеми“ не се чува.',
        assistiveTech: 'NVDA',
        email: null,
        page: null,
      },
    ]);
  });

  it('says to wait when too many reports came from this address', async () => {
    server.use(
      http.post(apiUrl('/feedback'), () =>
        HttpResponse.json(
          { code: 'too_many_attempts', message: 'Too many', retryAfterSeconds: 3600 },
          { status: 429 },
        ),
      ),
    );
    const { user } = renderApp('/accessibility');
    await user.type(
      await screen.findByRole('textbox', { name: 'Какво се случи?' }),
      'Менюто не се отваря.',
    );
    await user.click(screen.getByRole('button', { name: 'Изпрати' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Изпратихте много съобщения за кратко. Опитайте пак след около час.',
    );
  });

  it('is linked from the start page', async () => {
    renderApp('/');
    // From the accessibility section and from the footer, both to the statement.
    const links = await screen.findAllByRole('link', { name: 'Декларация за достъпност' });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute('href', '/accessibility');
  });
});

describe('feedback API against the mock', () => {
  it('takes reports without a session and refuses empty ones', async () => {
    const receipt = await sendFeedback({
      kind: 'accessibility',
      message: 'Липсва описание на снимка.',
      page: null,
      assistiveTech: null,
      email: 'ani@primer.bg',
    });
    expect(receipt.id).toBe('feedback-1');
    await expect(
      sendFeedback({
        kind: 'accessibility',
        message: ' ',
        page: null,
        assistiveTech: null,
        email: null,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
