import { type Block, findBlock, type Page, walk } from '@ssb/schema';
import type { TFunction } from 'i18next';

import { layerLabel } from '../layers/layerRows';

const list = (items: readonly string[], language: string) =>
  new Intl.ListFormat(language, { type: 'conjunction' }).format(items);

/** A block as one short phrase: its layer sentence without the final full stop. */
const phrase = (block: Block, language: string, t: TFunction) =>
  layerLabel(block, language, t).replace(/\.$/, '');

/** The first block in reading order that passes `test`. */
function firstBlock(page: Page, test: (block: Block) => boolean): Block | undefined {
  let found: Block | undefined;
  walk(page.root, (block) => {
    if (found) return false;
    if (test(block)) found = block;
    return undefined;
  });
  return found;
}

/** Images that show something but have no description for screen readers. */
function imagesWithoutText(page: Page): number {
  let count = 0;
  walk(page.root, (block) => {
    if (
      block.type === 'image' &&
      block.props.decorative !== true &&
      !String(block.props.alt ?? '').trim()
    ) {
      count += 1;
    }
  });
  return count;
}

/**
 * The page in plain words, without AI: what its parts are, its main heading and what is missing
 * for screen readers. "summary" is a few sentences; "detailed" adds what is inside each part.
 */
export function describePage(
  page: Page,
  language: string,
  t: TFunction,
  level: 'summary' | 'detailed' = 'summary',
): string {
  const parts = page.root.children;
  if (parts.length === 0) return t('editor.describe.empty', { title: page.title });

  const sentences = [
    t('editor.describe.parts', {
      title: page.title,
      count: parts.length,
      parts: list(
        parts.map((part) => phrase(part, language, t)),
        language,
      ),
    }),
  ];
  if (level === 'detailed') {
    parts.forEach((part, index) => {
      sentences.push(
        part.children.length
          ? t('editor.describe.partWith', {
              position: index + 1,
              part: phrase(part, language, t),
              children: list(
                part.children.map((child) => phrase(child, language, t)),
                language,
              ),
            })
          : t('editor.describe.part', { position: index + 1, part: phrase(part, language, t) }),
      );
    });
  }

  const mainHeading = firstBlock(
    page,
    (block) => block.type === 'heading' && block.props.level === 1,
  );
  sentences.push(
    mainHeading
      ? t('editor.describe.mainHeading', { text: String(mainHeading.props.text ?? '') })
      : t('editor.describe.noMainHeading'),
  );
  const missing = imagesWithoutText(page);
  if (missing > 0) sentences.push(t('editor.describe.imagesWithoutText', { count: missing }));
  return sentences.join(' ');
}

/** Where a block is: "Заглавие, ниво 1: … Позиция 1 от 4 в „Секция: Начало“." */
export function describeBlock(page: Page, id: string, language: string, t: TFunction): string {
  const found = findBlock(page, id);
  if (!found) return t('editor.describe.nothingSelected');
  const parent = found.ancestors.at(-1);
  if (!parent) return phrase(found.block, language, t);
  return t('editor.describe.block', {
    block: phrase(found.block, language, t),
    position: parent.children.indexOf(found.block) + 1,
    count: parent.children.length,
    parent: parent.id === page.root.id ? t('editor.move.page') : phrase(parent, language, t),
  });
}
