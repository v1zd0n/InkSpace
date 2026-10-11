import { useTranslation } from 'react-i18next';

import { useEditorStore } from '../editorStore';
import { useBlockDrag, useBlockDrop, useDragState } from '../move/MoveProvider';
import type { BlockBox } from './bridge';

const position = (box: BlockBox) => ({
  left: `${box.x}px`,
  top: `${box.y}px`,
  width: `${box.width}px`,
  height: `${box.height}px`,
});

function DropBox({ box }: { box: BlockBox }) {
  const drop = useBlockDrop(`preview:${box.id}`, box.id);
  return (
    <div
      ref={(element) => drop.attach(element)}
      className="preview-layer__box"
      data-drop={drop.indicator}
      style={position(box)}
    />
  );
}

function DragHandle({ box }: { box: BlockBox }) {
  const { t } = useTranslation();
  const drag = useBlockDrag(`handle:${box.id}`, box.id);
  return (
    <div
      ref={(element) => drag.attach(element)}
      {...drag.listeners}
      className="preview-layer__handle"
      style={{ left: `${box.x + box.width}px`, top: `${Math.max(box.y, 0)}px` }}
    >
      {t('editor.move.drag.handle')}
    </div>
  );
}

/**
 * Drag and drop over the live preview. The preview is another document, so the studio lays
 * boxes over it where the blocks are (the bridge reports their places): a handle on the
 * selected block to drag it, and while dragging, a drop target for every block. This layer is
 * for mouse and touch only and hidden from screen readers; the layers tree, Alt + arrows and
 * "Move to…" do the same with a keyboard.
 */
export function PreviewDropLayer({ boxes }: { boxes: readonly BlockBox[] }) {
  const { activeId } = useDragState();
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const rootId = useEditorStore((state) => state.page?.root.id);
  const selected = boxes.find((box) => box.id === selectedId && box.id !== rootId);

  return (
    <div className="preview-layer" data-dragging={activeId ? true : undefined} aria-hidden="true">
      {activeId && boxes.map((box) => <DropBox key={box.id} box={box} />)}
      {selected && <DragHandle box={selected} />}
    </div>
  );
}
