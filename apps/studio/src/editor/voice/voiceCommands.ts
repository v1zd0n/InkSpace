import { checkContrast } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import {
  type Block,
  defaultTokens,
  findBlock,
  fontSizes,
  type Page,
  parseTokenRef,
  type StyleProperty,
  walk,
} from '@ssb/schema';
import { colourWords, type ParsedCommand, type VoiceLanguage } from '@ssb/voice';
import type { TFunction } from 'i18next';

import { formatRatio } from '../../components/colour/ColourPicker';
import { blockTypeName } from '../blockLabels';
import { describeBlock, describePage } from '../describe/describePage';
import { deviceBreakpoints, type Device, useEditorStore } from '../editorStore';
import { layerLabel } from '../layers/layerRows';
import { insertPlace, starterBlock } from '../library/insertPlace';
import { moveOperation, moveProblem, stepPlace } from '../move/moves';
import { movedText, problemText } from '../move/moveTexts';
import { blockColours, colourOf } from '../properties/colourContext';
import { styleValueAt } from '../properties/fieldValues';
import type { PublishOutcome } from '../publish/usePublish';
import type { SaveStatus } from '../save/autosave';

/** What the studio says back after a voice command. */
export interface VoiceReply {
  text: string;
  /** False when the studio already said it (a new selection is announced by itself). */
  announce: boolean;
}

/** What a conversation remembers between two phrases: a question waiting for "да" or "не". */
export interface VoiceSession {
  pending: 'publish' | null;
}

/** What the commands need from the editor around them. */
export interface VoiceContext {
  t: TFunction;
  language: VoiceLanguage;
  publish(): Promise<PublishOutcome>;
  save(): Promise<SaveStatus>;
  stopListening(): void;
  /** Gives words that are not a command to the assistant; false when it cannot take them. */
  askAssistant(text: string): boolean;
}

const say = (text: string, announce = true): VoiceReply => ({ text, announce });
const phrase = (block: Block, language: string, t: TFunction) =>
  layerLabel(block, language, t).replace(/\.$/, '');

/** Every block in reading order, without the page itself. */
function blocksInOrder(page: Page): Block[] {
  const blocks: Block[] = [];
  walk(page.root, (block) => {
    if (block.id !== page.root.id) blocks.push(block);
  });
  return blocks;
}

const supports = (block: Block, property: StyleProperty) =>
  (registry.get(block.type)?.styles ?? []).includes(property);

/** The name of a spoken colour value: "червен", or the theme colour's name. */
function colourName(value: string, language: VoiceLanguage, t: TFunction): string {
  const token = parseTokenRef(value);
  if (token?.kind === 'color') return t(`editor.theme.colourNames.${token.name}`);
  return colourWords.find((entry) => entry.value === value)?.words[language][0] ?? value;
}

function select(id: string, page: Page, context: VoiceContext): VoiceReply {
  useEditorStore.getState().selectBlock(id);
  const block = findBlock(page, id)?.block;
  // The selection says itself ("Избрано: …"); the reply is for the spoken answer.
  return say(
    context.t('editor.announce.selected', {
      label: block ? layerLabel(block, context.language, context.t) : id,
    }),
    false,
  );
}

/** Changes one style property of the selected block in the current view. */
function setStyle(
  block: Block,
  property: StyleProperty,
  value: string,
  label: string,
  context: VoiceContext,
): void {
  const { device, apply } = useEditorStore.getState();
  apply(
    [
      {
        type: 'updateStyle',
        id: block.id,
        breakpoint: deviceBreakpoints[device],
        patch: { [property]: value },
      },
    ],
    context.t('editor.history.changeStyle', {
      field: label,
      block: phrase(block, context.language, context.t),
      device: context.t(`editor.device.${device}`),
    }),
  );
}

function stepSize(block: Block, direction: 1 | -1, context: VoiceContext): VoiceReply {
  const { t, language } = context;
  const name = phrase(block, language, t);
  if (!supports(block, 'fontSize')) return say(t('editor.voice.noTextSize', { block: name }));
  const breakpoint = deviceBreakpoints[useEditorStore.getState().device];
  const current = (styleValueAt(block.style, breakpoint, 'fontSize').value ?? 'md') as string;
  const next = fontSizes[fontSizes.indexOf(current as (typeof fontSizes)[number]) + direction];
  if (!next) return say(t(direction > 0 ? 'editor.voice.biggest' : 'editor.voice.smallest'));
  const label = t('editor.properties.styles.fontSize.label');
  setStyle(block, 'fontSize', next, label, context);
  return say(
    t('editor.announce.changed', {
      field: label,
      block: name,
      value: t(`editor.properties.styles.fontSize.options.${next}`),
    }),
  );
}

function setColour(
  block: Block,
  property: 'color' | 'backgroundColor',
  value: string,
  context: VoiceContext,
): VoiceReply {
  const { t, language } = context;
  const name = phrase(block, language, t);
  const label = t(`editor.properties.styles.${property}.label`);
  if (!supports(block, property))
    return say(t('editor.voice.noColour', { block: name, field: label }));
  setStyle(block, property, value, label, context);
  const reply = t('editor.announce.changed', {
    field: label,
    block: name,
    value: colourName(value, language, t),
  });
  // The text colour against what is behind it: warn when it became hard to read.
  const { page, site, device } = useEditorStore.getState();
  if (!page || property !== 'color') return say(reply);
  const tokens = site?.tokens ?? defaultTokens;
  const text = colourOf(tokens, value);
  const background = blockColours(page, block.id, deviceBreakpoints[device], tokens).partner(
    'color',
  );
  const check = text && background ? checkContrast(text, background.colour) : null;
  return say(
    check && !check.normalText
      ? `${reply} ${t('editor.voice.lowContrast', { ratio: formatRatio(check.ratio, language) })}`
      : reply,
  );
}

async function run(
  parsed: ParsedCommand,
  session: VoiceSession,
  context: VoiceContext,
): Promise<VoiceReply> {
  const { t, language } = context;
  const store = useEditorStore.getState();
  const page = store.page;
  if (!page) return say(t('editor.voice.noPage'));
  const selected = store.selectedBlockId
    ? findBlock(page, store.selectedBlockId)?.block
    : undefined;
  const needSelection = () => say(t('editor.voice.selectFirst'));

  switch (parsed.command) {
    case 'add': {
      const type = parsed.slots.block;
      if (!type || !registry.get(type)) return say(t('editor.voice.unknownBlock'));
      const place = insertPlace(page, registry, type, store.selectedBlockId);
      if (!place) return say(t('editor.library.noPlace', { name: blockTypeName(type, language) }));
      const block = starterBlock(type);
      store.apply(
        [{ type: 'insert', parentId: place.parentId, index: place.index, block }],
        t('editor.library.history', { name: blockTypeName(type, language) }),
      );
      store.selectBlock(block.id);
      const next = useEditorStore.getState().page!;
      return say(movedText(next, block.id, place, language, t, 'added'));
    }
    case 'delete': {
      const target =
        selected ??
        (parsed.slots.block
          ? blocksInOrder(page).find((block) => block.type === parsed.slots.block)
          : undefined);
      if (!target) return needSelection();
      const found = findBlock(page, target.id);
      const parent = found?.ancestors.at(-1);
      const siblings = parent?.children ?? [];
      const index = siblings.indexOf(target);
      const neighbour =
        siblings[index + 1] ??
        siblings[index - 1] ??
        (parent?.id === page.root.id ? undefined : parent);
      const label = phrase(target, language, t);
      store.apply([{ type: 'remove', id: target.id }], t('editor.history.delete', { label }));
      store.selectBlock(neighbour?.id ?? null);
      return say(t('editor.voice.deleted', { label }));
    }
    case 'moveUp':
    case 'moveDown': {
      if (!selected) return needSelection();
      const step = parsed.command === 'moveUp' ? 'up' : 'down';
      const place = stepPlace(page, selected.id, step);
      if (!place) return say(t(`editor.move.noStep.${step}`));
      const problem = moveProblem(page, registry, selected.id, place);
      if (problem) return say(problemText(problem, language, t));
      store.apply(
        [moveOperation(selected.id, place)],
        t('editor.history.move', { label: layerLabel(selected, language, t) }),
      );
      return say(movedText(useEditorStore.getState().page!, selected.id, place, language, t));
    }
    case 'bigger':
    case 'smaller':
      return selected
        ? stepSize(selected, parsed.command === 'bigger' ? 1 : -1, context)
        : needSelection();
    case 'colour':
    case 'background': {
      if (!selected) return needSelection();
      const value = parsed.slots.colour;
      if (!value) return say(t('editor.voice.whichColour'));
      return setColour(
        selected,
        parsed.command === 'colour' ? 'color' : 'backgroundColor',
        value,
        context,
      );
    }
    case 'align':
    case 'bold': {
      if (!selected) return needSelection();
      const property = parsed.command === 'align' ? 'textAlign' : 'fontWeight';
      const value = parsed.command === 'align' ? (parsed.slots.align ?? 'center') : 'bold';
      const label = t(`editor.properties.styles.${property}.label`);
      const name = phrase(selected, language, t);
      if (!supports(selected, property))
        return say(t('editor.voice.noStyle', { block: name, field: label }));
      setStyle(selected, property, value, label, context);
      return say(
        t('editor.announce.changed', {
          field: label,
          block: name,
          value:
            parsed.command === 'align'
              ? t(
                  `editor.properties.styles.textAlign.options.${value as 'left' | 'center' | 'right'}`,
                )
              : t('editor.properties.styles.fontWeight.options.bold'),
        }),
      );
    }
    case 'undo':
    case 'redo': {
      const step = parsed.command === 'undo' ? store.undo() : store.redo();
      if (!step)
        return say(
          t(
            parsed.command === 'undo'
              ? 'editor.history.nothingToUndo'
              : 'editor.history.nothingToRedo',
          ),
        );
      return say(
        t(parsed.command === 'undo' ? 'editor.history.undone' : 'editor.history.redone', {
          label: step.label,
        }),
      );
    }
    case 'next':
    case 'previous':
    case 'first':
    case 'last': {
      const order = blocksInOrder(page);
      if (order.length === 0) return say(t('editor.describe.empty', { title: page.title }));
      const index = selected ? order.indexOf(selected) : -1;
      const target =
        parsed.command === 'first'
          ? order[0]
          : parsed.command === 'last'
            ? order.at(-1)
            : parsed.command === 'next'
              ? order[index + 1]
              : index < 0
                ? order.at(-1)
                : order[index - 1];
      if (!target)
        return say(t(parsed.command === 'next' ? 'editor.voice.atEnd' : 'editor.voice.atStart'));
      return select(target.id, page, context);
    }
    case 'select': {
      const type = parsed.slots.block;
      const matches = blocksInOrder(page).filter((block) => block.type === type);
      if (!type || matches.length === 0) {
        return say(
          t('editor.voice.noSuchBlock', { name: type ? blockTypeName(type, language) : '' }),
        );
      }
      const after = selected ? blocksInOrder(page).indexOf(selected) : -1;
      const target =
        matches.find((block) => blocksInOrder(page).indexOf(block) > after) ?? matches[0]!;
      return select(target.id, page, context);
    }
    case 'describePage': {
      // The short version; the parts one by one only when asked, they can take a minute.
      const summary = describePage(page, language, t, 'summary');
      return say(
        page.root.children.length ? `${summary} ${t('editor.describe.detailsHint')}` : summary,
      );
    }
    case 'describeDetailed':
      return say(describePage(page, language, t, 'detailed'));
    case 'describeSelected':
      return say(
        selected
          ? describeBlock(page, selected.id, language, t)
          : t('editor.describe.nothingSelected'),
      );
    case 'device': {
      const device = (parsed.slots.device ?? 'desktop') as Device;
      store.setDevice(device);
      return say(t('editor.voice.device', { device: t(`editor.device.${device}`) }));
    }
    case 'save': {
      const status = await context.save();
      return say(status === 'saved' ? t('editor.save.saved') : t(`editor.save.${status}`));
    }
    case 'publish':
      session.pending = 'publish';
      return say(t('editor.voice.confirmPublish'));
    case 'confirm':
    case 'cancel':
      return say(t('editor.voice.nothingToConfirm'));
    case 'help':
      return say(t('editor.voice.helpSpoken'));
    case 'stopListening':
      context.stopListening();
      return say(t('editor.voice.stopped'));
  }
}

/**
 * Carries out a voice command in the editor, through the same operations as the mouse and the
 * keyboard (so every change is one undo step and is saved), and says what happened. Publishing
 * asks first; words that are no command go to the assistant when it can take them.
 */
export async function runVoiceCommand(
  parsed: ParsedCommand | null,
  heard: string,
  session: VoiceSession,
  context: VoiceContext,
): Promise<VoiceReply> {
  const { t } = context;
  if (session.pending) {
    const pending = session.pending;
    session.pending = null;
    if (parsed?.command === 'confirm' && pending === 'publish') {
      const outcome = await context.publish();
      if (outcome.kind === 'published') {
        return say(t('editor.publishing.announceDone', { url: outcome.result.url }));
      }
      if (outcome.kind === 'unsaved') {
        const reason =
          outcome.status === 'offline' || outcome.status === 'conflict' ? outcome.status : 'other';
        return say(t(`editor.publishing.unsaved.${reason}`));
      }
      return say(t('editor.publishing.failedText'));
    }
    if (parsed?.command === 'cancel') return say(t('editor.voice.cancelled'));
    // Anything else: the question is dropped and the new words count as a new command.
  }
  if (!parsed) {
    return say(
      context.askAssistant(heard)
        ? t('editor.voice.askingAssistant', { heard })
        : t('editor.voice.notUnderstood', { heard }),
    );
  }
  return run(parsed, session, context);
}
