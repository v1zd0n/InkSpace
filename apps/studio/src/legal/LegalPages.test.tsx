import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../i18n';
import { renderApp } from '../test/renderApp';
import { legalSections } from './LegalPages';

describe('legalSections', () => {
  it('gives every section of both pages a heading and a text, in order', () => {
    const t = i18n.getFixedT('bg');
    for (const page of ['privacy', 'terms'] as const) {
      const sections = legalSections(t, page);
      expect(sections.length).toBeGreaterThan(5);
      for (const [, section] of sections) {
        expect(section.title).toBeTruthy();
        expect(section.text).toBeTruthy();
      }
    }
    expect(legalSections(t, 'privacy')[0]?.[0]).toBe('who');
  });
});

describe('the privacy page', () => {
  it('is open to everyone and says what is kept, the cookies, the providers and the rights', async () => {
    renderApp('/privacy');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Поверителност и бисквитки' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Поверителност и бисквитки · InkSpace'));
    for (const name of [
      'Какво пазим',
      'Бисквитки и данни в браузъра',
      'Кой друг обработва данни',
      'Вашите права',
      'Връзка с нас',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    expect(screen.getByText(/Не използваме бисквитки за проследяване/)).toBeInTheDocument();
    expect(screen.getByText(/www\.cpdp\.bg/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'формата „Съобщете за проблем“.' })).toHaveAttribute(
      'href',
      '/accessibility#statement-report',
    );
    expect(screen.getByRole('link', { name: 'Условия за ползване' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(screen.getByText(/3 декември 2026/)).toBeInTheDocument();
  });
});

describe('the terms of use', () => {
  it('say what is not allowed and how to report it, and lead to the privacy page', async () => {
    renderApp('/terms');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Условия за ползване' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Какво не е позволено' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Сигнал за нарушение' })).toBeVisible();
    expect(screen.getByText(/фишинг/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Поверителност и бисквитки' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });
});

describe('the way to the legal pages', () => {
  it('is on the registration form, before the account is made', async () => {
    renderApp('/register');
    await screen.findByRole('heading', { level: 1, name: 'Създаване на профил' });
    expect(screen.getByRole('link', { name: 'Условията за ползване' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(screen.getByRole('link', { name: 'правилата за поверителност' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });
});
