import { type Block, createPage } from '@ssb/schema';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useEditorStore } from '../editorStore';
import { readingOrder } from './readingOrder';
import { useVisitor } from './visitorStore';

const block = (
  id: string,
  type: string,
  props: Record<string, unknown>,
  children: Block[] = [],
) => ({
  id,
  type,
  props,
  style: {},
  children,
});

describe('the visitor’s eyes', () => {
  it('reads the page as a screen reader does, and names a picture without a description', () => {
    const t = i18n.getFixedT('bg');
    const page = createPage({
      id: 'p',
      title: 'Начало',
      children: [
        block('s', 'section', {}, [
          block('h', 'heading', { text: 'Добре дошли', level: 1 }),
          block('t', 'text', { text: 'Здравейте,   приятели!' }),
          block('i', 'image', { src: '/media/a.jpg', alt: '', decorative: false }),
          block('d', 'image', { src: '/media/b.jpg', alt: '', decorative: true }),
          block('b', 'button', { label: 'Пишете ни', href: '/kontakti', variant: 'primary' }),
        ]),
      ],
    });
    expect(readingOrder(page, 'bg', t)).toEqual([
      { blockId: 'h', text: 'Заглавие, ниво 1: Добре дошли', problem: false },
      { blockId: 't', text: 'Здравейте, приятели!', problem: false },
      {
        blockId: 'i',
        text: 'Снимка без описание – посетителят не знае какво показва.',
        problem: true,
      },
      { blockId: 'b', text: 'Бутон: Пишете ни', problem: false },
    ]);
  });

  it('shows the page as a screen reader meets it, with the place outlined and written down', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    // In the settings, beside the site.
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    await user.click(screen.getByRole('tab', { name: 'Посетител' }));
    await user.selectOptions(screen.getByLabelText('Как го вижда посетител'), 'reader');
    await waitFor(() =>
      expect(document.getElementById('ssb-live-polite')?.textContent).toMatch(
        /^Посетител: С екранен четец\./,
      ),
    );
    const transcript = screen.getByRole('list', { name: 'Какво чува посетителят' });
    const first = within(transcript).getByRole('button', {
      name: 'Заглавие, ниво 1: Блогът на Мария',
    });
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(useVisitor.getState().spotlight).toBe('hero-title');

    await user.click(screen.getByRole('button', { name: 'Напред' }));
    expect(useVisitor.getState().spotlight).not.toBe('hero-title');
    // Nothing about the page itself changes.
    expect(useEditorStore.getState().history.past).toHaveLength(0);

    act(() => useVisitor.getState().setMode('none'));
  });
});
