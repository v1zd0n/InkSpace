import { findBlock, type Operation, type Page } from '@ssb/schema';

import { getPage, saveOperations } from '../api/pages';
import { uploadMedia } from '../api/blog';
import { dataUrlBlob, paintOne } from '../editor/assistant/siteArt';
import type { ArtSlot } from '../editor/assistant/siteParts';
import { useEditorStore } from '../editor/editorStore';
import { readStorage, safeSessionStorage, writeStorage } from '../utils/storage';
import { buildBlocks, type WizardAnswers } from './buildSite';
import { templateBriefs } from './templateBrief';

const key = (projectId: string) => `ssb.wizard.art.${projectId}`;

export interface TemplateArtRequest {
  homeId: string;
  slots: ArtSlot[];
}

export function queueTemplateArt(projectId: string, homeId: string, answers: WizardAnswers) {
  if (answers.purpose === 'blank') return;
  const direction = templateBriefs[answers.purpose];
  const sections = buildBlocks(answers, '').filter((block) => block.type === 'section');
  const context = [
    answers.name.trim(),
    answers.about.trim(),
    ...direction.questions.map(([id]) => answers.brief?.[id]?.trim() ?? ''),
  ]
    .filter(Boolean)
    .join('. ');
  const slots: ArtSlot[] = [];
  if (!answers.photo?.src.trim() && sections.some((section) => section.id === 'hero')) {
    slots.push({
      slot: 'scene',
      page: 0,
      blockId: 'hero',
      prop: 'image',
      kind: 'scene',
      kit: direction.kit,
      palette: '',
      subject: `${direction.subject}. Site brief: ${context}`.slice(0, 800),
    });
  }
  const detail = sections.find((section) => answers.sections.includes(section.id));
  if (detail) {
    slots.push({
      slot: 'prop1',
      page: 0,
      blockId: detail.id,
      prop: 'image',
      kind: 'scene',
      kit: direction.kit,
      palette: '',
      subject:
        `A quiet wide decorative illustration for the ${detail.props.label ?? detail.id} section. Related to: ${context}`.slice(
          0,
          800,
        ),
    });
  }
  if (slots.length)
    writeStorage(safeSessionStorage(), key(projectId), JSON.stringify({ homeId, slots }));
}

export function readTemplateArt(projectId: string): TemplateArtRequest | null {
  const stored = readStorage(safeSessionStorage(), key(projectId));
  try {
    return stored ? (JSON.parse(stored) as TemplateArtRequest) : null;
  } catch {
    return null;
  }
}

export function clearTemplateArt(projectId: string) {
  writeStorage(safeSessionStorage(), key(projectId), '');
}

function artOperations(page: Page, slot: ArtSlot, previous: unknown, url: string): Operation[] {
  const current = findBlock(page, slot.blockId)?.block;
  if (!current || current.props[slot.prop] !== previous) return [];
  return [
    {
      type: 'updateProps',
      id: current.id,
      patch: { [slot.prop]: url, overlay: 'dark' },
    },
  ];
}

export async function generateTemplateArt(
  projectId: string,
  { homeId, slots }: TemplateArtRequest,
  signal: AbortSignal,
  label: string,
): Promise<boolean> {
  let failed = false;
  for (const slot of slots) {
    signal.throwIfAborted();
    try {
      const start = await getPage(projectId, homeId);
      const block = findBlock(start.page, slot.blockId)?.block;
      if (!block || block.props[slot.prop]) continue;
      const result = await paintOne(projectId, slot, signal, () => {});
      signal.throwIfAborted();
      const media = await uploadMedia(
        projectId,
        await dataUrlBlob(result.image.dataUrl),
        `template-${slot.slot}.webp`,
      );
      signal.throwIfAborted();
      const editor = useEditorStore.getState();
      if (editor.projectId === projectId && editor.page?.id === homeId) {
        const operations = artOperations(editor.page, slot, block.props[slot.prop], media.url);
        if (operations.length) editor.apply(operations, label);
      } else {
        const latest = await getPage(projectId, homeId);
        const operations = artOperations(latest.page, slot, block.props[slot.prop], media.url);
        if (operations.length) await saveOperations(projectId, homeId, latest.version, operations);
      }
    } catch {
      signal.throwIfAborted();
      failed = true;
    }
  }
  return !failed;
}
