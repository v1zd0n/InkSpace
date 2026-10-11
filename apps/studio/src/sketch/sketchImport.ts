import { announce } from '@ssb/a11y';
import { replaceOperations } from '@ssb/sketch';
import { type Block, walk } from '@ssb/schema';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import { useEditorStore } from '../editor/editorStore';

interface PendingImport {
  projectId: string;
  blocks: Block[];
}

interface SketchImportState {
  pending: PendingImport | null;
  /** Keeps the page built from a sketch until the editor of that project opens. */
  queue(projectId: string, blocks: Block[]): void;
  /** The blocks waiting for this project, once (they are forgotten when taken). */
  take(projectId: string): Block[] | null;
}

export const useSketchImport = create<SketchImportState>()((set, get) => ({
  pending: null,
  queue: (projectId, blocks) => set({ pending: { projectId, blocks } }),
  take: (projectId) => {
    const { pending } = get();
    if (pending?.projectId !== projectId) return null;
    set({ pending: null });
    return pending.blocks;
  },
}));

/** How many blocks were read from the sketch (not the sections and columns around them). */
export function sketchBlockCount(blocks: readonly Block[]): number {
  let count = 0;
  for (const block of blocks) {
    walk(block, (child) => {
      if (child.meta?.source === 'sketch') count += 1;
    });
  }
  return count;
}

/**
 * In the editor: when a sketch was just turned into a page, put its blocks on the page in place
 * of the old ones, as one step that "undo" takes back, and say so.
 */
export function useSketchImportOnOpen(projectId: string): void {
  const { t } = useTranslation();
  useEffect(() => {
    const { page, apply } = useEditorStore.getState();
    if (!page) return;
    const blocks = useSketchImport.getState().take(projectId);
    if (!blocks?.length) return;
    apply(replaceOperations(page, blocks), t('sketch.convert.historyLabel'));
    announce(t('sketch.convert.done', { count: sketchBlockCount(blocks) }));
  }, [projectId, t]);
}
