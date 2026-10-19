import { newBlock, registry } from '@ssb/blocks';
import { type Block, createBlock, createPage, type Page } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import {
  describeBlock,
  describePage,
  describePageSentences,
  describeWords,
  shownIn,
} from './describePage';

const t = i18n.t.bind(i18n);
const en = i18n.getFixedT('en');

const page = (children: Block[], title = 'Проба') => createPage({ id: 'p', title, children });
const section = (children: Block[], props: Record<string, unknown> = {}) =>
  newBlock('section', { props, children });
/** How a block reads inside a sentence. */
const phrase = (block: Block, onPage: Page = page([section([block])])) =>
  describeWords(onPage, 'bg', t).block(block);

describe('describePage', () => {
  it('says the parts, what kinds of blocks there are and the main heading', () => {
    expect(describePage(fixtures.blogHome, 'bg', t)).toBe(
      'Страницата „Блогът на Мария“ има 3 части: секция „Начало“, секция „Последни статии“ и долна част „© 2026 Мария Петрова“. На нея има 5 заглавия, 4 текста, 1 снимка и 5 бутона. Главното заглавие е „Блогът на Мария“.',
    );
  });

  it('says every part, one by one, when asked for details', () => {
    const { summary, parts } = describePageSentences(fixtures.blogHome, 'bg', t, 'detailed');
    expect(summary).toHaveLength(3);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toMatch(
      /^Част 1 от 3: секция „Начало“\. В нея първо има главно заглавие „Блогът на Мария“, после текст „Здравейте! Аз съм Мария, учителка по история от Пловдив\. Тук пиша [^“]+…“, снимка с описание „Мария пред Античния театър в Пловдив“ и бутон „Прочетете последната статия“\.$/,
    );
    expect(parts[1]).toBe(
      'Част 2 от 3: секция „Последни статии“. В нея първо има заглавие от ниво 2 „Последни статии“, после 3 колони една до друга – колона 1: заглавие от ниво 3 „Римският стадион“, текст „Как разказах на шестокласниците за състезанията в древния Филипопол.“ и бутон „Прочетете „Римският стадион““; колона 2: заглавие от ниво 3 „Музеят на тютюна“, текст „Една малко позната сбирка в Стария град и защо децата я обичат.“ и бутон „Прочетете „Музеят на тютюна““; колона 3: заглавие от ниво 3 „Тракийски съкровища“, текст „Пет съкровища, които можете да видите без да пътувате далеч.“ и бутон „Прочетете „Тракийски съкровища““.',
    );
    expect(parts[2]).toBe(
      'Част 3 от 3: долна част „© 2026 Мария Петрова“. В нея има само бутон „Пишете ми“ за имейл.',
    );
    expect(describePage(fixtures.blogHome, 'bg', t, 'detailed')).toBe(
      [...summary, ...parts].join(' '),
    );
  });

  it('says what needs fixing for people with disabilities', () => {
    const broken = page([
      section([
        newBlock('heading', { props: { text: 'Първо', level: 1 } }),
        newBlock('heading', { props: { text: 'Второ', level: 1 } }),
        newBlock('image', { props: { src: '/a.jpg', alt: '' } }),
        newBlock('button', { props: { label: 'Още', href: '#' } }),
      ]),
    ]);
    expect(describePage(broken, 'bg', t)).toContain(
      'Главното заглавие е „Първо“. За поправяне: 2 главни заглавия вместо едно, 1 снимка без описание за незрящи, 1 бутон, който не води наникъде и 1 бутон с неясен текст.',
    );
    const gallery = page([
      newBlock('section', {
        children: [
          newBlock('image', { props: { src: '/a.jpg', alt: '' } }),
          newBlock('image', { props: { src: '/b.jpg', alt: '' } }),
          newBlock('image', { props: { src: '/c.jpg', decorative: true } }),
        ],
      }),
    ]);
    expect(describePage(gallery, 'bg', t)).toBe(
      'Страницата „Проба“ има 1 част: секция. На нея има 3 снимки. Страницата няма главно заглавие (ниво 1). За поправяне: 2 снимки без описание за незрящи.',
    );
  });

  it('says when a page or a part is still empty', () => {
    expect(describePage(page([]), 'bg', t)).toBe('Страницата „Проба“ е празна.');
    const parts = describePageSentences(
      page([section([]), newBlock('spacer')]),
      'bg',
      t,
      'detailed',
    ).parts;
    expect(parts).toEqual([
      'Част 1 от 2: секция. В нея още няма нищо.',
      'Част 2 от 2: празно място.',
    ]);
  });

  it('says which blocks do not show on every screen', () => {
    const detailed = describePage(fixtures.edgeCases, 'bg', t, 'detailed');
    expect(detailed).toContain(
      'текст „Виждате този текст само на компютър.“ (показва се само на компютър)',
    );
    expect(detailed).toContain(
      'текст „Виждате този текст само на телефон.“ (показва се само на телефон)',
    );
    const hidden = newBlock('text', {
      props: { text: 'Скрит' },
      style: { base: { hidden: true } },
    });
    expect(shownIn(hidden)).toEqual([]);
    expect(phrase(hidden)).toBe('текст „Скрит“ (не се показва на никой екран)');
    const notOnPhones = newBlock('text', {
      props: { text: 'Без телефон' },
      style: { mobile: { hidden: true } },
    });
    expect(phrase(notOnPhones)).toBe('текст „Без телефон“ (не се показва на телефон)');
  });

  it('speaks English too', () => {
    expect(describePage(fixtures.blogHome, 'en', en)).toBe(
      'The page “Блогът на Мария” has 3 parts: the section “Начало”, the section “Последни статии”, and the footer “© 2026 Мария Петрова”. It has 5 headings, 4 texts, 1 image, and 5 buttons. The main heading is “Блогът на Мария”.',
    );
    expect(describePage(fixtures.blogHome, 'en', en, 'detailed')).toContain(
      'Part 3 of 3: the footer “© 2026 Мария Петрова”. It only has the button “Пишете ми” to send an email.',
    );
  });
});

describe('the words for each block', () => {
  /** A page where a block of `type` can stand: in a section, in columns or in the page. */
  const pageWith = (block: Block) => {
    if (registry.canContain('page', block.type)) return page([block]);
    if (registry.canContain('section', block.type)) return page([section([block])]);
    return page([newBlock('columns', { children: [block] })]);
  };

  it.each(registry.all().filter((definition) => definition.type !== 'page'))(
    'describes "$type" offline, in both languages',
    ({ type }) => {
      const block = newBlock(type);
      const onPage = pageWith(block);
      for (const [language, translate] of [
        ['bg', t],
        ['en', en],
      ] as const) {
        const text = describePage(onPage, language, translate, 'detailed');
        expect(text).not.toMatch(/\{\{|undefined|NaN|editor\.describe/);
        if (type !== 'column') {
          expect(text).toContain(describeWords(onPage, language, translate).block(block));
        }
      }
      // Its own words, not the type's code name.
      expect(describePage(onPage, 'bg', t, 'detailed')).not.toContain(type);
    },
  );

  it('says headings with their level and texts by their start', () => {
    expect(phrase(newBlock('heading', { props: { text: 'Блог', level: 1 } }))).toBe(
      'главно заглавие „Блог“',
    );
    expect(phrase(newBlock('heading', { props: { text: 'За мен', level: 3 } }))).toBe(
      'заглавие от ниво 3 „За мен“',
    );
    expect(phrase(newBlock('text', { props: { text: 'Хляб\nКозунак\nБаница' } }))).toBe(
      'текст „Хляб, Козунак, Баница“',
    );
    expect(phrase(newBlock('text', { props: { text: ' ' } }))).toBe('празен текст');
  });

  it('says what an image or a video shows, or what is missing', () => {
    expect(phrase(newBlock('image', { props: { src: '/a.jpg', alt: 'Котка' } }))).toBe(
      'снимка с описание „Котка“',
    );
    expect(
      phrase(newBlock('image', { props: { src: '/a.jpg', alt: 'Котка', caption: 'Мурка' } })),
    ).toBe('снимка с описание „Котка“ и надпис „Мурка“');
    expect(phrase(newBlock('image', { props: { src: '/a.jpg', decorative: true } }))).toBe(
      'украсяваща снимка',
    );
    expect(phrase(newBlock('image', { props: { src: '/a.jpg' } }))).toBe('снимка без описание');
    expect(phrase(newBlock('image'))).toBe('място за снимка, която още не е избрана');
    expect(
      phrase(newBlock('video', { props: { url: 'https://youtu.be/x', title: 'Как се меси' } })),
    ).toBe('видео „Как се меси“');
    expect(phrase(newBlock('video', { props: { url: 'https://youtu.be/x' } }))).toBe(
      'видео без заглавие',
    );
    expect(phrase(newBlock('video'))).toBe('място за видео, което още не е избрано');
  });

  it('says where a button leads', () => {
    const target = section([], { label: 'Контакти', anchor: 'kontakti' });
    const button = (href: string) => newBlock('button', { props: { label: 'Пишете', href } });
    const buttons = [
      'mailto:a@b.bg',
      'tel:+359888',
      '#kontakti',
      '#main',
      '#nyakade',
      'https://primer.bg',
      '/za-nas',
      '',
      '#',
      'javascript:alert(1)',
    ].map(button);
    const onPage = page([section(buttons), target]);
    expect(buttons.map((item) => phrase(item, onPage))).toEqual([
      'бутон „Пишете“ за имейл',
      'бутон „Пишете“ за обаждане',
      'бутон „Пишете“ към секция „Контакти“',
      'бутон „Пишете“ към началото на страницата',
      'бутон „Пишете“ към друго място на страницата',
      'бутон „Пишете“ към друг сайт',
      'бутон „Пишете“',
      'бутон „Пишете“, който още не води наникъде',
      'бутон „Пишете“, който още не води наникъде',
      'бутон „Пишете“, който още не води наникъде',
    ]);
  });

  it('says menus with their links, forms, footers and sections', () => {
    expect(
      phrase(newBlock('navigation', { props: { brand: 'Слънце', links: 'Начало | #main\nМеню' } })),
    ).toBe('меню „Слънце“ с 2 връзки: Начало и Меню');
    expect(phrase(newBlock('navigation', { props: { links: 'Начало | /' } }))).toBe(
      'меню с 1 връзка: Начало',
    );
    expect(phrase(newBlock('navigation', { props: { links: '' } }))).toBe('меню без връзки');
    expect(phrase(newBlock('contact-form'))).toBe('форма за контакт с бутон „Изпрати“');
    expect(phrase(newBlock('footer'))).toBe('долна част');
    expect(phrase(section([], { label: 'За мен' }))).toBe('секция „За мен“');
  });

  it('falls back to the name and summary of a block type without its own words', () => {
    const map = createBlock('map', { props: { title: 'Карта на Казанлък' } });
    const onPage = page([section([map])]);
    expect(phrase(map, onPage)).toBe('map „Карта на Казанлък“');
    expect(describePage(onPage, 'bg', t)).toContain('На нея има map (1).');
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
