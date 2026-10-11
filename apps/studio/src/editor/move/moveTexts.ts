import { type Block, findBlock, type Page } from '@ssb/schema';
import type { TFunction } from 'i18next';

import { blockTypeName } from '../blockLabels';
import { layerLabel } from '../layers/layerRows';
import type { DropZone, MoveProblem, Place } from './moves';

/** A container as people know it: the page, or its layer sentence. */
export function containerLabel(block: Block, page: Page, language: string, t: TFunction): string {
  return block.id === page.root.id ? t('editor.move.page') : layerLabel(block, language, t);
}

/** Why a block cannot go somewhere, in words. */
export function problemText(problem: MoveProblem, language: string, t: TFunction): string {
  switch (problem.code) {
    case 'same-place':
      return t('editor.move.problems.samePlace');
    case 'inside-itself':
      return t('editor.move.problems.insideItself');
    case 'not-allowed': {
      const places = new Intl.ListFormat(language, { type: 'disjunction' }).format(
        problem.allowedParents.map((type) => blockTypeName(type, language)),
      );
      return t('editor.move.problems.notAllowed', {
        type: blockTypeName(problem.type, language),
        parent: blockTypeName(problem.parentType, language),
        places,
      });
    }
    case 'cannot-move':
      return t('editor.move.problems.cannotMove');
  }
}

/** Where a drop lands, e.g. "Преди „Заглавие, ниво 1: …“". */
export function zoneText(
  zone: DropZone,
  target: Block,
  page: Page,
  language: string,
  t: TFunction,
): string {
  return t(`editor.move.zones.${zone}`, { target: containerLabel(target, page, language, t) });
}

/**
 * "Moved: … Position 2 of 4 in “…”." for a block that is now at `place`; with `verb` "added",
 * the same sentence for a block that was just added.
 */
export function movedText(
  page: Page,
  blockId: string,
  place: Place,
  language: string,
  t: TFunction,
  verb: 'moved' | 'added' = 'moved',
): string {
  const block = findBlock(page, blockId)?.block;
  const parent = findBlock(page, place.parentId)?.block;
  if (!block || !parent) return '';
  return t(verb === 'added' ? 'editor.library.added' : 'editor.move.moved', {
    // The sentence adds its own full stop after the label.
    label: layerLabel(block, language, t).replace(/\.$/, ''),
    position: place.index + 1,
    count: parent.children.length,
    parent: containerLabel(parent, page, language, t),
  });
}
