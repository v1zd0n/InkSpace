import { registry } from '@ssb/blocks';
import { findBlock } from '@ssb/schema';
import {
  type Active,
  type Announcements,
  AutoScrollActivator,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  MeasuringStrategy,
  MouseSensor,
  type Over,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { createContext, type ReactNode, useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from '../editorStore';
import { layerLabel } from '../layers/layerRows';
import {
  type DropZone,
  type MoveProblem,
  moveProblem,
  type Place,
  placeFor,
  zoneAt,
} from './moves';
import { movedText, problemText, zoneText } from './moveTexts';
import { useMoveBlock } from './useMoveBlock';

/** The block under the pointer during a drag, and what dropping there would do. */
export interface DropTarget {
  readonly blockId: string;
  readonly zone: DropZone;
  readonly place: Place | null;
  readonly problem: MoveProblem | null;
}

interface DragState {
  readonly activeId: string | null;
  readonly target: DropTarget | null;
}

const DragStateContext = createContext<DragState>({ activeId: null, target: null });

/** The drag going on now, if any. */
export function useDragState(): DragState {
  return useContext(DragStateContext);
}

/** What a block shows while something is dragged over it. */
export type DropIndicator = DropZone | 'invalid' | undefined;

export function indicatorFor(state: DragState, blockId: string): DropIndicator {
  const target = state.target;
  if (!state.activeId || target?.blockId !== blockId) return undefined;
  if (target.problem?.code === 'same-place') return undefined;
  return target.problem || !target.place ? 'invalid' : target.zone;
}

const blockIdOf = (item: Active | Over | null): string | null => {
  const id = item?.data.current?.blockId;
  return typeof id === 'string' ? id : null;
};

/**
 * Makes an element drag a block. Only the pointer listeners are used: dnd-kit's keyboard
 * attributes would break the tree pattern, and keyboard users move blocks with Alt + arrows or
 * "Move to…" instead. `id` must be unique among draggables, e.g. "tree:hero".
 */
export function useBlockDrag(id: string, blockId: string, enabled = true) {
  const drag = useDraggable({ id, data: { blockId }, disabled: !enabled });
  const { activeId } = useDragState();
  return {
    /** Callback ref for the element that starts the drag. */
    attach: drag.setNodeRef,
    listeners: enabled ? drag.listeners : undefined,
    isDragging: activeId === blockId,
  };
}

/** Makes an element a drop target for a block, with the indicator to show while dragging. */
export function useBlockDrop(id: string, blockId: string) {
  const drop = useDroppable({ id, data: { blockId } });
  /** `attach` is the callback ref for the element that is the drop target. */
  return { attach: drop.setNodeRef, indicator: indicatorFor(useDragState(), blockId) };
}

/**
 * Drag and drop for blocks (dnd-kit): mouse and touch in the layers tree and over the preview.
 * The drop target is the smallest block under the pointer; its top, middle and bottom mean
 * before, inside and after. Places a block may not go are shown and explained, and dropping
 * there changes nothing. Every drop is one move operation, so it can be undone.
 */
export function MoveProvider({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const move = useMoveBlock();
  const selectBlock = useEditorStore((state) => state.selectBlock);
  const [state, setState] = useState<DragState>({ activeId: null, target: null });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const target = useRef<DropTarget | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold, so a finger can still scroll the tree and the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
  );

  const smallestUnderPointer: CollisionDetection = (args) => {
    pointer.current = args.pointerCoordinates;
    const area = (id: string | number) => {
      const rect = args.droppableRects.get(id);
      return rect ? rect.width * rect.height : Number.POSITIVE_INFINITY;
    };
    return [...pointerWithin(args)].sort((a, b) => area(a.id) - area(b.id));
  };

  const targetOf = (active: Active, over: Over | null): DropTarget | null => {
    const page = useEditorStore.getState().page;
    const movingId = blockIdOf(active);
    const overId = blockIdOf(over);
    if (!page || !over || !movingId || !overId) return null;
    const moving = findBlock(page, movingId)?.block;
    const under = findBlock(page, overId)?.block;
    if (!moving || !under) return null;
    const canHold = overId !== movingId && registry.canContain(under.type, moving.type);
    const offset = (pointer.current?.y ?? over.rect.top) - over.rect.top;
    const zone = zoneAt(offset, over.rect.height, canHold);
    const place = placeFor(page, movingId, overId, zone);
    return {
      blockId: overId,
      zone,
      place,
      problem: place ? moveProblem(page, registry, movingId, place) : { code: 'cannot-move' },
    };
  };

  const update = (next: DropTarget | null, activeId: string | null) => {
    const current = target.current;
    target.current = next;
    if (
      current?.blockId !== next?.blockId ||
      current?.zone !== next?.zone ||
      current?.problem?.code !== next?.problem?.code
    ) {
      setState({ activeId, target: next });
    }
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    const id = blockIdOf(active);
    target.current = null;
    setState({ activeId: id, target: null });
    if (id) selectBlock(id);
  };

  const onDragMove = ({ active, over }: DragMoveEvent) =>
    update(targetOf(active, over), blockIdOf(active));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = blockIdOf(active);
    const drop = targetOf(active, over);
    target.current = drop;
    setState({ activeId: null, target: null });
    if (id && drop?.place && !drop.problem) move(id, drop.place, { silent: true });
  };

  const onDragCancel = () => {
    target.current = null;
    setState({ activeId: null, target: null });
  };

  const labelOf = (id: string | null) => {
    const page = useEditorStore.getState().page;
    const block = page && id ? findBlock(page, id)?.block : undefined;
    return block ? layerLabel(block, i18n.language, t) : '';
  };

  const describeTarget = (drop: DropTarget | null) => {
    const page = useEditorStore.getState().page;
    const under = page && drop ? findBlock(page, drop.blockId)?.block : undefined;
    if (!page || !drop || !under) return '';
    if (drop.problem && drop.problem.code !== 'same-place') {
      return t('editor.move.drag.overInvalid', {
        reason: problemText(drop.problem, i18n.language, t),
      });
    }
    return t('editor.move.drag.over', {
      place: zoneText(drop.zone, under, page, i18n.language, t),
    });
  };

  // Screen readers hear every step of a drag in Bulgarian (or English).
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('editor.move.drag.start', { label: labelOf(blockIdOf(active)) }),
    onDragMove: () => undefined,
    onDragOver: () => describeTarget(target.current) || undefined,
    onDragEnd: ({ active }) => {
      const page = useEditorStore.getState().page;
      const id = blockIdOf(active);
      const drop = target.current;
      if (!page || !id || !drop?.place || drop.problem) return t('editor.move.drag.invalidDrop');
      return movedText(page, id, drop.place, i18n.language, t);
    },
    onDragCancel: () => t('editor.move.drag.cancel'),
  };

  const dragged = state.activeId;
  const status = describeTarget(state.target);
  const invalid = Boolean(state.target?.problem && state.target.problem.code !== 'same-place');

  return (
    <DndContext
      sensors={sensors}
      // The list scrolls when the pointer nears its edge, not when the dragged block (with all
      // the blocks inside it) reaches past it.
      autoScroll={{ activator: AutoScrollActivator.Pointer }}
      collisionDetection={smallestUnderPointer}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t('editor.move.drag.instructions') },
      }}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <DragStateContext.Provider value={state}>{children}</DragStateContext.Provider>
      <DragOverlay dropAnimation={null}>
        {dragged ? (
          <div className="drag-preview" data-invalid={invalid || undefined}>
            <span className="drag-preview__label">{labelOf(dragged)}</span>
            {status && <span className="drag-preview__status">{status}</span>}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
