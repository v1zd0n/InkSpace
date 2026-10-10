import { announce } from '@ssb/a11y';
import { type Block, findBlock } from '@ssb/schema';
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useEditorStore } from '../editorStore';
import { layerLabel, visibleRows } from './layerRows';

/** The layer name people can type is kept as short as the page format allows. */
const maxNameLength = 80;

function RenameInput({
  initial,
  label,
  onDone,
}: {
  initial: string;
  label: string;
  /** The new name, or null when renaming was cancelled. */
  onDone: (value: string | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <input
      ref={ref}
      className="tree__rename"
      aria-label={label}
      defaultValue={initial}
      maxLength={maxNameLength}
      onKeyDown={(event) => {
        // Arrow keys and Delete belong to the text field while renaming, not to the tree.
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          finish(event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          finish(null);
        }
      }}
      onBlur={(event) => finish(event.currentTarget.value)}
    />
  );
}

/** The tree item element of an event, and its block id. */
function itemOf(target: EventTarget | null): { element: HTMLElement; id: string } | null {
  const element = (target as HTMLElement | null)?.closest<HTMLElement>('[role="treeitem"]');
  const id = element?.dataset.blockId;
  return element && id ? { element, id } : null;
}

/**
 * The blocks of the page as a tree (WAI-ARIA tree view pattern). This is the main way keyboard
 * and screen reader users find their way around the page:
 * Up/Down move, Right/Left open and close (or go to the first child / the parent), Home/End,
 * Enter selects, Delete deletes after asking, F2 renames. Only one item is in the Tab order.
 */
export function LayersTree() {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const hoveredId = useEditorStore((state) => state.hoveredBlockId);
  const selectBlock = useEditorStore((state) => state.selectBlock);
  const hoverBlock = useEditorStore((state) => state.hoverBlock);
  const apply = useEditorStore((state) => state.apply);

  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const items = useRef(new Map<string, HTMLDivElement>());
  const focusRequest = useRef<string | null>(null);
  const idPrefix = useId();

  const rows = useMemo(() => (page ? visibleRows(page.root, collapsed) : []), [page, collapsed]);
  const indexOf = (id: string | null) => rows.findIndex((row) => row.block.id === id);
  const activeId =
    [focusedId, selectedId].find((id) => id !== null && indexOf(id) >= 0) ??
    rows[0]?.block.id ??
    null;

  // A block selected elsewhere (e.g. in the preview) gets its parents opened.
  useEffect(
    () =>
      useEditorStore.subscribe((state, previous) => {
        const id = state.selectedBlockId;
        if (!id || id === previous.selectedBlockId || !state.page) return;
        const ancestors = findBlock(state.page, id)?.ancestors ?? [];
        // The selected block becomes the item Tab returns to (as the tree pattern asks).
        setFocusedId(null);
        setCollapsed((current) => {
          if (!ancestors.some((block) => current.has(block.id))) return current;
          const next = new Set(current);
          for (const block of ancestors) next.delete(block.id);
          return next;
        });
      }),
    [],
  );

  useEffect(() => {
    if (selectedId) items.current.get(selectedId)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId]);

  // DOM focus moves only when the keyboard (or a finished action) asked for it.
  useEffect(() => {
    const id = focusRequest.current;
    if (!id) return;
    focusRequest.current = null;
    items.current.get(id)?.focus();
  });

  if (!page) return null;

  const focusItem = (id: string) => {
    focusRequest.current = id;
    setFocusedId(id);
  };

  const setOpen = (id: string, open: boolean) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (open) next.delete(id);
      else next.add(id);
      return next;
    });

  const labelOf = (block: Block) => layerLabel(block, i18n.language, t);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = indexOf(activeId);
    const row = rows[index];
    if (!row || renamingId) return;
    const id = row.block.id;
    const goTo = (target: number) => {
      const next = rows[target];
      if (next) focusItem(next.block.id);
    };

    switch (event.key) {
      case 'ArrowDown':
        goTo(index + 1);
        break;
      case 'ArrowUp':
        goTo(index - 1);
        break;
      case 'Home':
        goTo(0);
        break;
      case 'End':
        goTo(rows.length - 1);
        break;
      case 'ArrowRight':
        if (row.hasChildren && !row.expanded) setOpen(id, true);
        else if (row.expanded) goTo(index + 1);
        break;
      case 'ArrowLeft':
        if (row.expanded) setOpen(id, false);
        else if (row.parentId) focusItem(row.parentId);
        break;
      case 'Enter':
        selectBlock(id);
        break;
      case 'Delete':
        setDeletingId(id);
        break;
      case 'F2':
        setRenamingId(id);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const item = itemOf(event.target);
    if (!item || renamingId === item.id) return;
    if ((event.target as HTMLElement).closest('[data-toggle]')) {
      setOpen(item.id, collapsed.has(item.id));
      return;
    }
    focusItem(item.id);
    selectBlock(item.id);
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const item = itemOf(event.target);
    if (item && item.element === event.target) setFocusedId(item.id);
  };

  const finishRename = (id: string, value: string | null) => {
    setRenamingId(null);
    focusItem(id);
    const block = findBlock(page, id)?.block;
    if (value === null || !block) return;
    const name = value.trim();
    if (name === (block.meta?.name ?? '')) return;
    apply(
      [{ type: 'updateMeta', id, patch: { name: name || null } }],
      t('editor.history.rename', { label: labelOf(block) }),
    );
    announce(name ? t('editor.announce.renamed', { name }) : t('editor.announce.nameRemoved'));
  };

  const confirmDelete = () => {
    const index = indexOf(deletingId);
    const row = rows[index];
    setDeletingId(null);
    if (!row) return;
    // Focus goes to the next block after the deleted one and its children, or the one before.
    const next = rows.slice(index + 1).find((candidate) => candidate.level <= row.level);
    const nextId = next?.block.id ?? rows[index - 1]?.block.id;
    const label = labelOf(row.block);
    apply([{ type: 'remove', id: row.block.id }], t('editor.history.delete', { label }));
    announce(t('editor.announce.deleted', { label }));
    if (nextId) focusItem(nextId);
  };

  const renderItems = (blocks: readonly Block[], level: number): ReactNode =>
    blocks.map((block, index) => {
      const hasChildren = block.children.length > 0;
      const expanded = hasChildren && !collapsed.has(block.id);
      const labelId = `${idPrefix}-${block.id}`;
      return (
        <div
          key={block.id}
          ref={(element) => {
            if (element) items.current.set(block.id, element);
            else items.current.delete(block.id);
          }}
          role="treeitem"
          aria-labelledby={labelId}
          aria-level={level}
          aria-posinset={index + 1}
          aria-setsize={blocks.length}
          aria-selected={block.id === selectedId}
          aria-expanded={hasChildren ? expanded : undefined}
          tabIndex={block.id === activeId ? 0 : -1}
          data-block-id={block.id}
          data-hovered={block.id === hoveredId || undefined}
          className="tree__item"
        >
          <div className="tree__row" style={{ paddingInlineStart: `${(level - 1) * 1.25}rem` }}>
            <span
              className={`tree__toggle${hasChildren ? (expanded ? ' tree__toggle--open' : ' tree__toggle--closed') : ''}`}
              aria-hidden="true"
              data-toggle={hasChildren || undefined}
            />
            {renamingId === block.id ? (
              <RenameInput
                initial={block.meta?.name ?? ''}
                label={t('editor.layers.renameLabel')}
                onDone={(value) => finishRename(block.id, value)}
              />
            ) : (
              <span id={labelId} className="tree__label">
                {labelOf(block)}
              </span>
            )}
          </div>
          {expanded && <div role="group">{renderItems(block.children, level + 1)}</div>}
        </div>
      );
    });

  const deleting = deletingId ? findBlock(page, deletingId)?.block : undefined;

  return (
    <>
      {/* The tree handles keys and clicks for its items; tabIndex -1 keeps it out of the Tab order. */}
      <div
        role="tree"
        aria-label={t('editor.layers.label')}
        tabIndex={-1}
        className="tree"
        onKeyDown={onKeyDown}
        onClick={onClick}
        onFocus={onFocus}
        onMouseOver={(event) => hoverBlock(itemOf(event.target)?.id ?? null)}
        onMouseLeave={() => hoverBlock(null)}
      >
        {renderItems(page.root.children, 1)}
      </div>
      <ConfirmDialog
        open={deleting !== undefined}
        title={t('editor.layers.deleteTitle')}
        description={deleting ? t('editor.layers.deleteText', { label: labelOf(deleting) }) : ''}
        confirmLabel={t('editor.layers.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingId(null)}
      />
    </>
  );
}
