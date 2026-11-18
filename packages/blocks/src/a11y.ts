import { type Block, type Page, walk } from '@ssb/schema';

import type { A11yIssue, AnyBlockDefinition } from './defineBlock.js';
import type { BlockRegistry } from './registry.js';

/**
 * Messages of the accessibility rules, by rule id. {{name}} is replaced by the issue's params.
 * The studio shows them next to the block; the compiler prints them as warnings.
 */
export const a11yMessages = {
  bg: {
    'page-one-h1':
      'Страницата трябва да има точно едно главно заглавие (ниво 1). Сега има {{count}}.',
    'heading-order':
      'Заглавието е ниво {{actual}}. Използвайте ниво {{expected}} или по-малко, за да не се пропуска ниво.',
    'image-alt': 'Опишете снимката с няколко думи или я отбележете като украса.',
    'image-src': 'Изберете снимка.',
    'illustration-alt': 'Опишете илюстрацията с няколко думи или я отбележете като украса.',
    'link-href': 'Бутонът няма работещ адрес.',
    'link-text': 'Текстът на бутона трябва да казва къде води, не само „{{text}}“.',
    'text-empty': 'Текстът е празен.',
    'navigation-links': 'Менюто няма връзки. Добавете по една на ред: текст | адрес.',
    'video-title':
      'Дайте заглавие на видеото, за да знаят и хората, които не го виждат, какво показва.',
    'video-url': 'Поставете адрес на видео от YouTube, Vimeo или видеофайл.',
    'section-image-contrast':
      'Текстът върху снимка се чете трудно. Изберете затъмняване или изсветляване на снимката.',
    'quote-author': 'Напишете кой е казал думите.',
    'gallery-alt': 'Опишете всяка снимка след „|“. Без описание: {{count}}.',
    'gallery-empty': 'Галерията няма снимки. Добавете по една на ред: адрес | описание.',
    'faq-empty': 'Няма въпроси. Добавете по един на ред: въпрос | отговор.',
    'faq-answer': 'Въпроси без отговор: {{count}}. Напишете отговора след „|“.',
    'stats-label': 'Напишете след всяко число какво брои: число | какво.',
    'scene-heading':
      'Сложете заглавие в сцената, за да казва и с думи какво е сайтът, не само с картина.',
    'sticker-alt': 'Опишете стикера с няколко думи или го отбележете като украса.',
  },
  en: {
    'page-one-h1': 'A page needs exactly one main heading (level 1). It has {{count}}.',
    'heading-order':
      'This heading is level {{actual}}. Use level {{expected}} or lower so no level is skipped.',
    'image-alt': 'Describe the image in a few words, or mark it as decorative.',
    'image-src': 'Choose an image.',
    'illustration-alt': 'Describe the illustration in a few words, or mark it as decoration.',
    'link-href': 'The button has no working address.',
    'link-text': 'The button text should say where it leads, not only “{{text}}”.',
    'text-empty': 'The text is empty.',
    'navigation-links': 'The menu has no links. Add one per line: text | address.',
    'video-title': 'Give the video a title, so people who cannot see it know what it shows.',
    'video-url': 'Paste the address of a YouTube or Vimeo video, or of a video file.',
    'section-image-contrast':
      'Text over a picture is hard to read. Choose to darken or lighten the picture.',
    'quote-author': 'Write who said the words.',
    'gallery-alt': 'Describe each picture after “|”. Without a description: {{count}}.',
    'gallery-empty': 'The gallery has no pictures. Add one per line: address | description.',
    'faq-empty': 'There are no questions. Add one per line: question | answer.',
    'faq-answer': 'Questions without an answer: {{count}}. Write the answer after “|”.',
    'stats-label': 'Write after each number what it counts: number | what.',
    'scene-heading':
      'Put a heading in the scene, so it says in words what the site is, not only in a picture.',
    'sticker-alt': 'Describe the sticker in a few words, or mark it as decoration.',
  },
} as const;
export type A11yRuleId = keyof (typeof a11yMessages)['bg'];

/** The message of an issue in a language, with its params filled in. */
export function a11yMessage(issue: A11yIssue, language: 'bg' | 'en'): string {
  const messages: Readonly<Record<string, string>> = a11yMessages[language];
  const template = messages[issue.ruleId] ?? issue.ruleId;
  return template.replace(/{{(\w+)}}/g, (_, name: string) => String(issue.params?.[name] ?? ''));
}

/** Props of a block with the definition's defaults filled in, or null when they are not valid. */
export function parseProps(
  definition: AnyBlockDefinition,
  block: Block,
): Record<string, unknown> | null {
  const parsed = definition.props.safeParse({ ...definition.defaults, ...block.props });
  return parsed.success ? parsed.data : null;
}

/** Runs the accessibility rules of every block, in reading order. */
export function checkA11y(page: Page, registry: BlockRegistry): A11yIssue[] {
  const typed: { block: Block; definition: AnyBlockDefinition; props: Record<string, unknown> }[] =
    [];
  walk(page.root, (block) => {
    const definition = registry.get(block.type);
    const props = definition && parseProps(definition, block);
    if (definition && props) typed.push({ block, definition, props });
  });

  const headingLevels = typed
    .map(({ definition, props }) => definition.headingLevel?.(props))
    .filter((level): level is number => level !== undefined);

  const issues: A11yIssue[] = [];
  let previousHeadingLevel: number | null = null;
  for (const { block, definition, props } of typed) {
    for (const rule of definition.a11y) {
      const found = rule.check({ ...block, props }, { page, previousHeadingLevel, headingLevels });
      if (found) issues.push({ ruleId: rule.id, blockId: block.id, ...found });
    }
    previousHeadingLevel = definition.headingLevel?.(props) ?? previousHeadingLevel;
  }
  return issues;
}
