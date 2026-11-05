import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { type Block, findBlock } from '@ssb/schema';
import { Check, CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import { blockTypeName } from '../blockLabels';
import { useDock } from '../dock/dockStore';
import { useEditorStore } from '../editorStore';
import {
  confirmOperation,
  isUncertain,
  nextUncertain,
  possibleTypes,
  replaceTypeOperations,
  uncertainIds,
} from './uncertain';

/** Which block's review box should take focus once it is shown (after a jump or a choice). */
const useReviewFocus = create<{ target: string | null }>()(() => ({ target: null }));

/** The ids of the unsure blocks of the open page, in reading order. */
export function useUncertainIds(): string[] {
  const page = useEditorStore((state) => state.page);
  return useMemo(() => (page ? uncertainIds(page) : []), [page]);
}

/**
 * Jumps to the next (or previous) unsure block: selects it, says which one it is and where it
 * is in the list, opens the settings (where its review box is) and puts focus on that box.
 */
export function useReviewJump() {
  const { t, i18n } = useTranslation();
  return useCallback(
    (direction: 'next' | 'previous' = 'next') => {
      const { page, selectedBlockId, selectBlock } = useEditorStore.getState();
      const ids = page ? uncertainIds(page) : [];
      const target = nextUncertain(ids, selectedBlockId, direction);
      if (!page || !target) {
        announce(t('editor.review.none'));
        return;
      }
      const block = findBlock(page, target)?.block;
      useReviewFocus.setState({ target });
      selectBlock(target);
      const dock = useDock.getState();
      dock.show('settings');
      dock.setCollapsed(dock.sides.settings, false);
      announce(
        t('editor.review.jumped', {
          position: ids.indexOf(target) + 1,
          count: ids.length,
          name: block ? blockTypeName(block.type, i18n.language) : '',
        }),
      );
    },
    [t, i18n.language],
  );
}

/** F8 goes to the next unsure block and Shift+F8 to the previous one, anywhere in the editor. */
export function useReviewShortcut() {
  const jump = useReviewJump();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F8' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      jump(event.shiftKey ? 'previous' : 'next');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jump]);
}

/** Above the layers tree: how many blocks wait for a check, and the way to the next one. */
export function UncertainNotice() {
  const { t } = useTranslation();
  const ids = useUncertainIds();
  const jump = useReviewJump();
  if (ids.length === 0) return null;

  return (
    <div className="review-notice">
      <CircleHelp className="icon review-notice__icon" aria-hidden="true" />
      <p className="review-notice__text">{t('editor.review.waiting', { count: ids.length })}</p>
      <button
        type="button"
        className="button button--small"
        aria-keyshortcuts="F8"
        onClick={() => jump('next')}
      >
        {t('editor.review.next')}
      </button>
    </div>
  );
}

/**
 * "Did you mean…?" for the selected block when the recognizer was unsure: what it was read as
 * and how sure, a button to confirm it, and the other types that fit there. Every choice is one
 * undoable step; afterwards focus goes on to the next unsure block, or back to the tree.
 */
export function ReviewBox({ block }: { block: Block }) {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const apply = useEditorStore((state) => state.apply);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const focusTarget = useReviewFocus((state) => state.target);
  const jump = useReviewJump();

  useEffect(() => {
    if (focusTarget !== block.id) return;
    useReviewFocus.setState({ target: null });
    headingRef.current?.focus();
  }, [focusTarget, block.id]);

  if (!page || !isUncertain(block)) return null;
  const name = blockTypeName(block.type, i18n.language);
  const options = possibleTypes(page, block.id, registry);

  /**
   * After a choice: the next unsure block, or the block in the tree when none is left (the
   * blocks open again, and the tree is there a moment later).
   */
  const goOn = () => {
    const after = useEditorStore.getState().page;
    if (after && uncertainIds(after).length > 0) {
      jump('next');
      return;
    }
    useDock.getState().show('blocks');
    const id = block.id;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[role="treeitem"][data-block-id="${id}"]`)?.focus(),
    );
  };

  const confirm = () => {
    apply([confirmOperation(block.id)], t('editor.review.historyConfirm', { name }));
    announce(t('editor.review.confirmed', { name }));
    goOn();
  };

  const replace = (type: string) => {
    const other = blockTypeName(type, i18n.language);
    apply(
      replaceTypeOperations(page, block.id, type, registry),
      t('editor.review.historyReplace', { name, other }),
    );
    announce(t('editor.review.replaced', { name, other }));
    goOn();
  };

  return (
    <section aria-labelledby={headingId} className="review">
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="review__title">
        <CircleHelp className="icon" aria-hidden="true" />
        {t('editor.review.title')}
      </h3>
      <p className="review__text">
        {t('editor.review.text', {
          name,
          percent: Math.round((block.meta?.confidence ?? 0) * 100),
        })}
      </p>
      <div className="review__choices">
        <button type="button" className="button button--primary button--small" onClick={confirm}>
          <Check className="icon" aria-hidden="true" />
          {t('editor.review.confirm', { name })}
        </button>
        {options.map((type) => (
          <button
            key={type}
            type="button"
            className="button button--small"
            onClick={() => replace(type)}
          >
            {t('editor.review.instead', { name: blockTypeName(type, i18n.language) })}
          </button>
        ))}
      </div>
    </section>
  );
}
