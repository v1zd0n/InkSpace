import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { checkOp, findBlock } from '@ssb/schema';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useModal } from '../blog/useModal';
import { useEditorStore } from '../editor/editorStore';
import { useAssistantStore } from '../editor/assistant/assistantStore';
import { moveProblem, stepPlace } from '../editor/move/moves';
import { insertReusable } from './blocks';
import { selectionScope, useSelectionScope } from './selection';
import { useWorkspace } from './WorkspaceDialog';
const alignmentOptions = ['left', 'center', 'right'] as const;

/** A keyboard-accessible toolbar beside the preview, without changing the editor layout. */
export function SelectionTools() {
  const { t } = useTranslation('workspace');
  const page = useEditorStore((state) => state.page);
  const id = useEditorStore((state) => state.selectedBlockId);
  const [editing, setEditing] = useState<'text' | 'ask' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const block = page && id ? findBlock(page, id)?.block : undefined;
  if (!page || !block || block.type === 'page') return null;
  const text =
    typeof block.props.text === 'string' && ['heading', 'text'].includes(block.type)
      ? block.props.text
      : null;
  const supports = registry.get(block.type)?.styles ?? [];
  const changeStyle = (patch: {
    color?: string;
    backgroundColor?: string;
    textAlign?: 'left' | 'center' | 'right';
  }) => {
    const state = useEditorStore.getState();
    if (!state.page) return;
    const breakpoint: 'base' | 'mobile' | 'tablet' =
      state.device === 'desktop' ? 'base' : state.device === 'phone' ? 'mobile' : 'tablet';
    const op = { type: 'updateStyle' as const, id: block.id, breakpoint, patch };
    if (!checkOp(state.page, op, registry)) {
      state.apply([op], t('changed'));
      announce(t('changed'));
    }
  };
  const move = (direction: 'up' | 'down') => {
    const place = stepPlace(page, block.id, direction);
    if (place && !moveProblem(page, registry, block.id, place))
      useEditorStore
        .getState()
        .apply(
          [{ type: 'move', id: block.id, newParentId: place.parentId, index: place.index }],
          t('changed'),
        );
  };
  return (
    <div
      className="selection-tools"
      role="group"
      aria-label={t('selected', { name: String(block.props.label ?? block.type) })}
    >
      {text !== null && (
        <button type="button" className="button button--small" onClick={() => setEditing('text')}>
          {t('edit')}
        </button>
      )}
      {supports.includes('color') && (
        <label>
          {t('color')}
          <input
            type="color"
            aria-label={t('color')}
            value={
              typeof block.style.base?.color === 'string' && block.style.base.color.startsWith('#')
                ? block.style.base.color
                : '#1d4ed8'
            }
            onChange={(event) => changeStyle({ color: event.target.value })}
          />
        </label>
      )}
      {supports.includes('backgroundColor') && (
        <label>
          {t('backgroundColor')}
          <input
            type="color"
            aria-label={t('backgroundColor')}
            value={
              typeof block.style.base?.backgroundColor === 'string' &&
              block.style.base.backgroundColor.startsWith('#')
                ? block.style.base.backgroundColor
                : '#ffffff'
            }
            onChange={(event) => changeStyle({ backgroundColor: event.target.value })}
          />
        </label>
      )}
      {supports.includes('textAlign') &&
        alignmentOptions.map((align) => (
          <button
            type="button"
            className="button button--small"
            key={align}
            onClick={() => changeStyle({ textAlign: align })}
          >
            {t(align)}
          </button>
        ))}
      <button
        type="button"
        className="button button--small"
        disabled={!stepPlace(page, block.id, 'up')}
        onClick={() => move('up')}
      >
        {t('up')}
      </button>
      <button
        type="button"
        className="button button--small"
        disabled={!stepPlace(page, block.id, 'down')}
        onClick={() => move('down')}
      >
        {t('down')}
      </button>
      <button
        type="button"
        className="button button--small"
        onClick={() => insertReusable(block, t('duplicate'))}
      >
        {t('duplicate')}
      </button>
      <button
        type="button"
        className="button button--small"
        onClick={() => useWorkspace.getState().show('section')}
      >
        {t('saveSection')}
      </button>
      <button type="button" className="button button--small" onClick={() => setEditing('ask')}>
        {t('ask')}
      </button>
      <button type="button" className="button button--small" onClick={() => setConfirm(true)}>
        {t('deleteBlock')}
      </button>
      {confirm && (
        <span role="group" aria-label={t('deleteBlock')}>
          <button
            type="button"
            className="button"
            onClick={() => {
              useEditorStore.getState().apply([{ type: 'remove', id: block.id }], t('deleteBlock'));
              useEditorStore.getState().selectBlock(null);
              setConfirm(false);
            }}
          >
            {t('apply')}
          </button>
          <button type="button" className="button" onClick={() => setConfirm(false)}>
            {t('cancel')}
          </button>
        </span>
      )}
      {editing && (
        <SelectionDialog
          key={block.id + editing}
          mode={editing}
          blockId={block.id}
          initialText={editing === 'text' ? (text ?? '') : ''}
          close={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function SelectionDialog({
  mode,
  blockId,
  initialText,
  close,
}: {
  mode: 'text' | 'ask';
  blockId: string;
  initialText: string;
  close(): void;
}) {
  const { t } = useTranslation('workspace');
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, 'textarea');
  const [text, setText] = useState(initialText);
  const [problem, setProblem] = useState(false);
  const [scope] = useState(() => {
    const page = useEditorStore.getState().page;
    return page && selectionScope(page, blockId);
  });
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="selection-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="selection-title">{t(mode === 'text' ? 'edit' : 'target')}</h2>
      {mode === 'ask' && <p>{t('targetHint')}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const state = useEditorStore.getState();
          if (
            !state.page ||
            !scope ||
            selectionScope(state.page, blockId)?.fingerprint !== scope.fingerprint
          ) {
            setProblem(true);
            return;
          }
          if (mode === 'text') {
            const op = { type: 'updateProps' as const, id: blockId, patch: { text } };
            if (checkOp(state.page, op, registry)) {
              setProblem(true);
              return;
            }
            state.apply([op], t('changed'));
          } else {
            useSelectionScope.getState().setTarget(scope);
            useAssistantStore.getState().setOpen(true);
            useAssistantStore.getState().ask(text);
          }
          close();
        }}
      >
        <label className="field__label">
          {t(mode === 'text' ? 'text' : 'prompt')}
          <textarea
            className="field__input"
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        {problem && <p role="alert">{t('invalidTarget')}</p>}
        <button className="button button--primary" disabled={!text.trim()}>
          {t(mode === 'text' ? 'apply' : 'send')}
        </button>
        <button type="button" className="button" onClick={close}>
          {t('cancel')}
        </button>
      </form>
    </dialog>
  );
}
