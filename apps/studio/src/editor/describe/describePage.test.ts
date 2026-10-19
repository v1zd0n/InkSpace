import { newBlock } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import { describeBlock, describePage } from './describePage';

const t = i18n.t.bind(i18n);

describe('describePage', () => {
  it('says the parts of the page and its main heading', () => {
    expect(describePage(fixtures.blogHome, 'bg', t)).toBe(
      'Страницата „Блогът на Мария“ има 3 части: Секция: Начало, Секция: Последни статии и Долна част: © 2026 Мария Петрова. Главното заглавие е „Блогът на Мария“.',
    );
  });

  it('says what is inside each part when asked for details', () => {
    const text = describePage(fixtures.blogHome, 'bg', t, 'detailed');
    expect(text).toContain('1. Секция: Начало, в нея: Заглавие, ниво 1: Блогът на Мария, ');
    expect(text).toContain('3. Долна част: © 2026 Мария Петрова, в нея: Бутон: Пишете ми.');
  });

  it('says what is missing for screen readers and speaks English too', () => {
    const page = createPage({
      id: 'p',
      title: 'Галерия',
      children: [
        newBlock('image', { props: { src: '/a.jpg', alt: '', decorative: false } }),
        newBlock('image', { props: { src: '/b.jpg', alt: '', decorative: true } }),
      ],
    });
    expect(describePage(page, 'bg', t)).toBe(
      'Страницата „Галерия“ има 2 части: Снимка и Снимка. Страницата няма главно заглавие (ниво 1). 1 снимка няма описание за незрящи.',
    );
    expect(describePage(page, 'en', i18n.getFixedT('en'))).toContain(
      '1 image has no description for blind people.',
    );
    expect(describePage(createPage({ id: 'e', title: 'Празна' }), 'bg', t)).toBe(
      'Страницата „Празна“ е празна.',
    );
  });
});

describe('describeBlock', () => {
  it('says the block and where it is', () => {
    expect(describeBlock(fixtures.blogHome, 'hero-title', 'bg', t)).toBe(
      'Заглавие, ниво 1: Блогът на Мария. Позиция 1 от 4 в „Секция: Начало“.',
    );
    expect(describeBlock(fixtures.blogHome, 'footer', 'bg', t)).toBe(
      'Долна част: © 2026 Мария Петрова. Позиция 3 от 3 в „Страницата“.',
    );
    expect(describeBlock(fixtures.blogHome, 'missing', 'bg', t)).toBe('Нищо не е избрано.');
  });
});
