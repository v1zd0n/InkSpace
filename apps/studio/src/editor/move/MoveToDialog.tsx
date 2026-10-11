import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { type Block, findBlock, type Page } from '@ssb/schema';
import type { TFunction } from 'i18next';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFocusWrap } from '../../components/useFocusWrap';
import { useEditorStore } from '../editorStore';
import { layerLabel } from '../layers/layerRows';
import { currentPlace, type PlaceGroup, validPlaces } from './moves';
import { containerLabel, problemText } from './moveTexts';
import { useMoveBlock } from './useMoveBlock';

/** Container names for the list; blocks with the same name get their position added. */
function groupLabels(groups: readonly PlaceGroup[], page: Page, language: string, t: TFunction) {
  const names = groups.map(({ container }) => containerLabel(container, page, language, t));
  return groups.map(({ container }, index) => {
    const name = names[index] ?? '';
    if (names.filter((other) => other === name).length < 2) return name;
    const location = findBlock(page, container.id);
    const count = location?.parent?.children.length ?? 1;
    const position = (location?.index ?? 0) + 1;
    return `${name}, ${t('editor.move.nth', { position, count })}`;
  });
}

/** Name of the block a position follows; siblings with the same name get their position added. */
function afterLabel(after: Block, page: Page, language: string, t: TFunction): string {
  const name = layerLabel(after, language, t);
  const location = findBlock(page, after.id);
  const siblings = location?.parent?.children ?? [];
  const same = siblings.filter((block) => layerLabel(block, language, t) === name);
  if (same.length < 2 || !location) return name;
  return `${name}, ${t('editor.move.nth', { position: location.index + 1, count: siblings.length })}`;
}

interface MoveToDialogProps {
  open: boolean;
  blockId: string;
  onClose(): void;
}

/**
 * "Move to…": the non-drag way to move a block anywhere (WCAG 2.5.7). Lists only the places the
 * block may go: first the container, then the position in it. A native modal dialog, so focus
 * stays inside and Escape closes it; focus returns to the button that opened it.
 */
export function MoveToDialog({ open, blockId, onClose }: MoveToDialogProps) {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const move = useMoveBlock();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstRef = useRef<HTMLSelectElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const whereId = useId();
  const positionId = useId();
  useFocusWrap(dialogRef, open);
  const [containerId, setContainerId] = useState<string | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setContainerId(null);
    setIndex(null);
  }

  const block: Block | undefined = page ? findBlock(page, blockId)?.block : undefined;
  const groups = open && page ? validPlaces(page, registry, blockId) : [];
  const labels = page ? groupLabels(groups, page, i18n.language, t) : [];
  const here = page ? currentPlace(page, blockId) : null;
  const group =
    groups.find(({ container }) => container.id === containerId) ??
    groups.find(({ container }) => container.id === here?.parentId) ??
    groups[0];
  const place =
    group?.places.find(({ place: option }) => option.index === index) ?? group?.places[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      (firstRef.current ?? closeRef.current)?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  const label = block && page ? layerLabel(block, i18n.language, t) : '';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!place) return;
          const problem = move(blockId, place.place);
          if (problem) announce(problemText(problem, i18n.language, t));
          onClose();
        }}
      >
        <h2 id={titleId} className="dialog__title">
          {t('editor.move.dialog.title', { label })}
        </h2>
        {group && place ? (
          <div className="form">
            <div className="field">
              <label htmlFor={whereId} className="field__label">
                {t('editor.move.dialog.where')}
              </label>
              <select
                ref={firstRef}
                id={whereId}
                className="field__input"
                value={group.container.id}
                onChange={(event) => {
                  setContainerId(event.target.value);
                  setIndex(null);
                }}
              >
                {groups.map(({ container }, at) => (
                  <option key={container.id} value={container.id}>
                    {labels[at]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={positionId} className="field__label">
                {t('editor.move.dialog.position')}
              </label>
              <select
                id={positionId}
                className="field__input"
                value={place.place.index}
                onChange={(event) => setIndex(Number(event.target.value))}
              >
                {group.places.map(({ place: option, after }) => (
                  <option key={option.index} value={option.index}>
                    {after && page
                      ? t('editor.move.dialog.after', {
                          label: afterLabel(after, page, i18n.language, t),
                        })
                      : t('editor.move.dialog.start')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <p>{t('editor.move.dialog.none')}</p>
        )}
        <div className="dialog__actions">
          <button ref={closeRef} type="button" className="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {place && (
            <button type="submit" className="button button--primary">
              {t('editor.move.dialog.confirm')}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
