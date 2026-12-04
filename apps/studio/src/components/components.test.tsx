import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { LanguageSwitcher } from './LanguageSwitcher';
import { Logo } from './Logo';
import { PageHeading } from './PageHeading';
import { mainContentId, SkipLink } from './SkipLink';
import { TextField } from './TextField';
import { useDocumentTitle } from './useDocumentTitle';

describe('SkipLink', () => {
  it('moves focus to the main content', async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <button type="button">Меню</button>
        <main id={mainContentId} tabIndex={-1}>
          Съдържание
        </main>
      </>,
    );

    await user.tab();
    const link = screen.getByRole('link', { name: 'Към основното съдържание' });
    expect(link).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

describe('PageHeading', () => {
  it('is an h1 that script can focus', () => {
    render(<PageHeading>Моите проекти</PageHeading>);
    const heading = screen.getByRole('heading', { level: 1, name: 'Моите проекти' });
    expect(heading).toHaveAttribute('tabindex', '-1');
  });
});

describe('useDocumentTitle', () => {
  function Page({ title }: { title: string }) {
    useDocumentTitle(title);
    return null;
  }

  it('adds the app name to the page title', () => {
    const { rerender } = render(<Page title="Вход" />);
    expect(document.title).toBe('Вход · InkSpace');

    rerender(<Page title="Моите проекти" />);
    expect(document.title).toBe('Моите проекти · InkSpace');
  });
});

describe('TextField', () => {
  it('links the label, hint and error to the input', () => {
    render(
      <TextField
        name="password"
        type="password"
        label="Парола"
        autoComplete="new-password"
        required
        hint="Поне 8 знака."
        error="Паролата трябва да е поне 8 знака."
      />,
    );

    const input = screen.getByLabelText('Парола');
    expect(input).toBeRequired();
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Поне 8 знака. Паролата трябва да е поне 8 знака.');
  });

  it('is valid and has no description without hint and error', () => {
    render(<TextField name="email" type="email" label="Имейл" autoComplete="email" />);

    const input = screen.getByLabelText('Имейл');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});

describe('LanguageSwitcher', () => {
  it('starts in Bulgarian and switches the whole UI to English', async () => {
    const user = userEvent.setup();
    render(<LanguageSwitcher />);

    const select = screen.getByLabelText('Език');
    expect(select).toHaveValue('bg');

    await user.selectOptions(select, 'en');

    expect(await screen.findByLabelText('Language')).toHaveValue('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('names each language in that language', () => {
    render(<LanguageSwitcher />);
    expect(screen.getByRole('option', { name: 'English' })).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('option', { name: 'Български' })).toHaveAttribute('lang', 'bg');
  });
});

describe('Logo', () => {
  it('shows the name as text, with the mark hidden from screen readers', () => {
    const { container } = render(<Logo />);
    expect(container.querySelector('.logo')).toHaveTextContent('InkSpace');
    // One word: all of it in the gradient, with no spaces around it.
    expect(container.querySelector('.logo__name')?.textContent).toBe('InkSpace');
    expect(container.querySelector('.logo__name span')).toHaveTextContent('InkSpace');
    // The snail is decoration: an image with no name of its own.
    expect(container.querySelector('img.logo__mark')).toHaveAttribute('alt', '');
  });

  it('keeps the name for screen readers when only the mark is shown', () => {
    render(
      <a href="/">
        <Logo showName={false} />
      </a>,
    );
    expect(screen.getByRole('link', { name: 'InkSpace' })).toBeInTheDocument();
  });
});
