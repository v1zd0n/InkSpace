import { wordScore } from './distance.js';
import {
  type CommandGrammar,
  type CommandId,
  type FixedSlots,
  grammar as defaultGrammar,
} from './grammar.js';
import { fillerWords, tokenize, type VoiceLanguage } from './text.js';
import { defaultVocabulary, type SlotName, type Vocabulary } from './vocabulary.js';

/** A command found in what people said, with the values of its slots. */
export interface ParsedCommand<Command extends string = CommandId> {
  command: Command;
  slots: Partial<Record<SlotName, string>>;
  /** From 0 to 1: how well the words matched and how many of them were used. */
  confidence: number;
  /** The words as they were heard. */
  heard: string;
}

/** Below this, a match is too unsure to act on. */
export const minConfidence = 0.72;

/** How many unknown words may come before an expected one ("иди *на* заглавието"). */
const maxSkip = 2;

type Group =
  | { kind: 'words'; optional: boolean; alternatives: string[][] }
  | { kind: 'slot'; optional: boolean; slot: SlotName };

interface CompiledPhrase {
  command: string;
  groups: Group[];
  slots: FixedSlots;
}

function compile(command: string, say: string, slots: FixedSlots): CompiledPhrase {
  const groups = say.split(' ').map((part): Group => {
    const optional = part.endsWith('?');
    const body = optional ? part.slice(0, -1) : part;
    const slot = /^\{(\w+)\}$/.exec(body)?.[1];
    return slot
      ? { kind: 'slot', optional, slot: slot as SlotName }
      : {
          kind: 'words',
          optional,
          alternatives: body.split('|').map((alternative) => alternative.split('_')),
        };
  });
  return { command, groups, slots };
}

/**
 * How well `expected` (one or more words) matches the heard words starting at `start`; also as
 * one joined word, because recognition splits and joins words ("на горе" for "нагоре").
 */
function matchAt(
  tokens: readonly string[],
  start: number,
  expected: readonly string[],
): { score: number; length: number } | null {
  let best: { score: number; length: number } | null = null;
  const consider = (score: number, length: number) => {
    if (score > 0 && (!best || score > best.score)) best = { score, length };
  };
  // Word by word.
  if (start + expected.length <= tokens.length) {
    const scores = expected.map((word, index) => wordScore(tokens[start + index]!, word));
    if (scores.every((score) => score > 0)) {
      consider(scores.reduce((sum, score) => sum + score, 0) / scores.length, expected.length);
    }
  }
  // Joined: two heard words for one expected, or one heard word for several expected.
  const joinedExpected = expected.join('');
  for (const length of [1, 2]) {
    if (start + length > tokens.length || (length === expected.length && length === 1)) continue;
    const heard = tokens.slice(start, start + length).join('');
    consider(wordScore(heard, joinedExpected) * 0.98, length);
  }
  return best;
}

/** The best match of a group at `position` or a little later (skipping unknown words). */
function matchGroup(
  tokens: readonly string[],
  position: number,
  group: Group,
  vocabulary: Vocabulary,
  language: VoiceLanguage,
): { score: number; start: number; end: number; value?: string } | null {
  let best: { score: number; start: number; end: number; value?: string } | null = null;
  for (let start = position; start <= Math.min(position + maxSkip, tokens.length - 1); start += 1) {
    const candidates =
      group.kind === 'words'
        ? group.alternatives.map((words) => ({ words, value: undefined as string | undefined }))
        : vocabulary[group.slot].flatMap((entry) =>
            entry.words[language].map((phrase) => ({
              words: phrase.split(' '),
              value: entry.value,
            })),
          );
    for (const candidate of candidates) {
      const found = matchAt(tokens, start, candidate.words);
      // A later start costs a little, so the nearest good match wins.
      const score = found ? found.score - (start - position) * 0.01 : 0;
      if (found && (!best || score > best.score)) {
        best = { score, start, end: start + found.length, value: candidate.value };
      }
    }
  }
  return best;
}

function matchPhrase(
  phrase: CompiledPhrase,
  tokens: readonly string[],
  vocabulary: Vocabulary,
  language: VoiceLanguage,
): Omit<ParsedCommand<string>, 'heard'> | null {
  let position = 0;
  let used = 0;
  const scores: number[] = [];
  const slots: Partial<Record<SlotName, string>> = { ...phrase.slots };
  for (const group of phrase.groups) {
    const found =
      position < tokens.length ? matchGroup(tokens, position, group, vocabulary, language) : null;
    if (!found) {
      if (group.optional) continue;
      return null;
    }
    scores.push(found.score);
    used += found.end - found.start;
    position = found.end;
    if (group.kind === 'slot' && found.value !== undefined) slots[group.slot] = found.value;
  }
  if (scores.length === 0) return null;
  const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  const coverage = used / tokens.length;
  return { command: phrase.command, slots, confidence: mean * (0.5 + 0.5 * coverage) };
}

export interface ParseOptions<Command extends string = CommandId> {
  language: VoiceLanguage;
  vocabulary?: Partial<Vocabulary>;
  /** The commands to look for: the editor's by default, or another set (the post editor's). */
  grammar?: CommandGrammar<Command>;
}

/**
 * Finds the command in what people said, despite small recognition mistakes ("добави заглафие"),
 * extra words ("моля, добави нова снимка") and word forms ("заглавието"). Null when nothing
 * matches well enough. Several things heard (speech recognition's alternatives) can be given;
 * the best command among them wins.
 */
export function parseCommand<Command extends string = CommandId>(
  heard: string | readonly string[],
  {
    language,
    vocabulary,
    grammar = defaultGrammar as unknown as CommandGrammar<Command>,
  }: ParseOptions<Command>,
): ParsedCommand<Command> | null {
  const words = { ...defaultVocabulary, ...vocabulary };
  // In the order of the grammar: of two phrases that match as well, the first one wins.
  const commands = Object.keys(grammar) as Command[];
  const phrases = commands.flatMap((command) =>
    grammar[command][language].map((phrase) =>
      typeof phrase === 'string'
        ? compile(command, phrase, {})
        : compile(command, phrase.say, phrase.slots),
    ),
  );
  let best: ParsedCommand<Command> | null = null;
  for (const text of typeof heard === 'string' ? [heard] : heard) {
    const tokens = tokenize(text, language).filter((token) => !fillerWords[language].has(token));
    if (tokens.length === 0) continue;
    for (const phrase of phrases) {
      const found = matchPhrase(phrase, tokens, words, language);
      if (
        found &&
        found.confidence >= minConfidence &&
        (!best || found.confidence > best.confidence)
      ) {
        best = { ...found, command: found.command as Command, heard: text };
      }
    }
  }
  return best;
}
