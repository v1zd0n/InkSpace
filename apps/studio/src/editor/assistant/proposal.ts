import { registry } from '@ssb/blocks';
import {
  applyOp,
  type Block,
  checkOp,
  findBlock,
  type Operation,
  operationSchema,
  type Page,
} from '@ssb/schema';
import type { UIMessage } from 'ai';
import type { TFunction } from 'i18next';
import { z } from 'zod';

import { blockLabels, blockTypeName } from '../blockLabels';
import type {
  DrawingChange,
  DrawingPart,
  DrawingStart,
  GenerationProgress,
  StrokePart,
} from './drawingParts';
import { layerLabel } from '../layers/layerRows';
import type { SiteConcept, SiteProgress, SiteProposal, SiteQuestions } from './siteParts';
import { scopedOperations, type SelectionScope } from '../../workspace/selection';

/**
 * Changes the assistant proposes for one page (B14): page operations from @ssb/schema and the
 * page version they were made for. They arrive as a `data-proposal` part of an answer.
 */
export const proposalSchema = z.object({
  id: z.string().min(1),
  pageId: z.string().min(1),
  baseVersion: z.number().int().min(0),
  operations: z.array(operationSchema).min(1),
  scope: z.object({ pageId: z.string(), id: z.string(), fingerprint: z.string() }).optional(),
});
export type Proposal = z.infer<typeof proposalSchema>;

/** A message of the chat; assistant answers may carry a proposal, or draw. */
export type AssistantMessage = UIMessage<
  never,
  {
    proposal: Proposal;
    'drawing-start': DrawingStart;
    stroke: StrokePart;
    drawing: DrawingPart;
    'drawing-candidate': DrawingPart;
    'drawing-change': DrawingChange;
    'generation-progress': GenerationProgress;
    'site-questions': SiteQuestions;
    'site-progress': SiteProgress;
    'site-concept': SiteConcept;
    'site-proposal': SiteProposal;
  }
>;

/** The text of a message, its proposal and the drawing it made, if it has them. */
export function messageContent(message: AssistantMessage): {
  text: string;
  proposal: Proposal | null;
  drawing: DrawingPart | null;
  questions: SiteQuestions | null;
  site: SiteProposal | null;
} {
  let text = '';
  let proposal: Proposal | null = null;
  let drawing: DrawingPart | null = null;
  let questions: SiteQuestions | null = null;
  let site: SiteProposal | null = null;
  for (const part of message.parts) {
    if (part.type === 'text') text += part.text;
    else if (part.type === 'data-proposal') proposal = part.data;
    else if (part.type === 'data-drawing' || part.type === 'data-drawing-candidate')
      drawing = part.data;
    else if (part.type === 'data-site-questions') questions = part.data;
    else if (part.type === 'data-site-proposal') site = part.data;
  }
  return { text: text.trim(), proposal, drawing, questions, site };
}

/** The proposal applied to a copy of the page, and the blocks it adds or changes. */
export interface ProposalPreview {
  page: Page;
  /** Blocks to mark in the preview: added, moved or changed ones (removed ones are gone). */
  changed: string[];
}

/**
 * Applies the proposal to a copy of the page, checking every operation against the blocks'
 * rules like a change made by hand. Null when it no longer fits the page (e.g. a block it
 * changes was removed meanwhile). The open page itself never changes here.
 */
export function previewProposal(
  page: Page,
  ops: readonly Operation[],
  scope?: SelectionScope,
): ProposalPreview | null {
  if (scope && !scopedOperations(page, scope, ops)) return null;
  let current = page;
  const changed: string[] = [];
  for (const op of ops) {
    if (checkOp(current, op, registry)) return null;
    current = applyOp(current, op).page;
    const id = op.type === 'insert' ? op.block.id : op.type === 'remove' ? null : op.id;
    if (id && !changed.includes(id)) changed.push(id);
  }
  return { page: current, changed: changed.filter((id) => findBlock(current, id)) };
}

/** "„Заглавие, ниво 1: Блогът на Мария“" – a block as the layers tree names it, in quotes. */
function quoted(block: Block, language: string, t: TFunction): string {
  return t('editor.assistant.quoted', { name: layerLabel(block, language, t) });
}

/** Where a block is in `page`: under the block before it, or at the start of its parent. */
function placeText(page: Page, blockId: string, language: string, t: TFunction): string {
  const found = findBlock(page, blockId);
  const parent = found?.ancestors.at(-1);
  if (!found || !parent) return '';
  const before = parent.children[parent.children.indexOf(found.block) - 1];
  if (before) return t('editor.assistant.place.after', { name: quoted(before, language, t) });
  if (parent.id === page.root.id) return t('editor.assistant.place.pageStart');
  return t('editor.assistant.place.startOf', { name: quoted(parent, language, t) });
}

/** Where the sentences come from: what a proposal will do, or what the snail does right now. */
export type OpsPrefix = 'editor.assistant.ops' | 'editor.assistant.show.ops';

function describeOperation(
  before: Page,
  after: Page,
  op: Operation,
  language: string,
  t: TFunction,
  prefix: OpsPrefix,
): string {
  if (op.type === 'insert') {
    return t(`${prefix}.insert`, {
      type: blockTypeName(op.block.type, language),
      place: placeText(after, op.block.id, language, t),
    });
  }
  const block = findBlock(before, op.id)?.block;
  const name = block ? quoted(block, language, t) : op.id;
  switch (op.type) {
    case 'remove':
      return t(`${prefix}.remove`, { name });
    case 'move':
      return t(`${prefix}.move`, { name, place: placeText(after, op.id, language, t) });
    case 'updateProps': {
      const labels = block ? blockLabels(block.type, language)?.props : undefined;
      const fields = Object.keys(op.patch).map((key) => labels?.[key]?.label ?? key);
      return t(`${prefix}.updateProps`, {
        name,
        fields: new Intl.ListFormat(language, { type: 'conjunction' }).format(fields),
      });
    }
    case 'updateStyle':
      return t(`${prefix}.updateStyle.${op.breakpoint}`, { name });
    case 'updateMeta':
      return t(`${prefix}.updateMeta`, { name });
  }
}

/**
 * The proposal in plain words, one sentence per operation, e.g. "Ще добави „Снимка“ под
 * „Заглавие, ниво 1: Блогът на Мария“." Call it only for a proposal that fits the page. With
 * the show's prefix the sentences say what the snail does now ("Добавя …").
 */
export function describeProposal(
  page: Page,
  ops: readonly Operation[],
  language: string,
  t: TFunction,
  prefix: OpsPrefix = 'editor.assistant.ops',
): string[] {
  let current = page;
  return ops.map((op) => {
    const next = applyOp(current, op).page;
    const sentence = describeOperation(current, next, op, language, t, prefix);
    current = next;
    return sentence;
  });
}
