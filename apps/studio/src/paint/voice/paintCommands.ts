import { type BrushStyle, hexToRgb, rgbToHex } from '@ssb/paint';

import { colourFromWords } from '../drawings/drawingWords';
import type { PaintOptions, PaintTool } from '../PaintEngine';

/**
 * Short commands that change the brush while painting, said ("червено", "по-дебело", "маркер",
 * "пауза") or chosen on the hand's wheel of colours. They work at once and without the internet:
 * they never go to the assistant. A command is only a whole short phrase, so "оцвети котката в
 * червено" stays a change of a drawing and "нарисувай котка" a request to the assistant.
 */
export type PaintCommand =
  | { kind: 'colour'; colour: string }
  | { kind: 'previousColour' }
  | { kind: 'shade'; step: 1 | -1 }
  | { kind: 'size'; step: 1 | -1 }
  | { kind: 'sizeTo'; size: number }
  | { kind: 'opacity'; step: 1 | -1 }
  | { kind: 'brush'; brush: BrushStyle }
  | { kind: 'tool'; tool: PaintTool }
  | { kind: 'symmetry'; on: boolean }
  | { kind: 'hand'; action: 'pause' | 'resume' | 'pinch' | 'point' | 'wheel' }
  | { kind: 'describe' };

/** The sizes of the brush, as in the paint mode's slider. */
export const smallestSize = 1;
export const biggestSize = 80;

/** Words that may come before or after a command and change nothing ("смени на", "моля"). */
const before =
  /^(?:моля\s+)?(?:направи|смени(?:\s+на)?|сложи|избери|дай(?:\s+ми)?|искам|давай|please|make\s+it|switch\s+to|change\s+to|use|choose|give\s+me|set)\s+/;
const after = /\s+(?:моля|please)$/;

/** The words of a phrase, small letters, without punctuation and filler words. */
export function normalise(text: string): string {
  let said = text
    .toLowerCase()
    .replace(/[.,!?;:„“"'«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  said = said.replace(after, '').replace(before, '');
  return said.trim();
}

const phrases: readonly [RegExp, PaintCommand][] = [
  [
    /^(?:по-|по )дебел[оаи]?(?: четка| линия)?$|^thicker$|^bigger(?: brush)?$/,
    { kind: 'size', step: 1 },
  ],
  [
    /^(?:по-|по )тън(?:ко|ка|ък|ки)(?: четка| линия)?$|^thinner$|^smaller(?: brush)?$/,
    { kind: 'size', step: -1 },
  ],
  [/^най-дебел[оаи]?$|^thickest$/, { kind: 'sizeTo', size: biggestSize }],
  [/^най-тън(?:ко|ка|ък)$|^thinnest$/, { kind: 'sizeTo', size: smallestSize }],
  [/^(?:по-|по )свет(?:ло|ъл|ла)(?: цвят)?$|^lighter(?: colou?r)?$/, { kind: 'shade', step: 1 }],
  [/^(?:по-|по )тъм(?:но|ен|на)(?: цвят)?$|^darker(?: colou?r)?$/, { kind: 'shade', step: -1 }],
  [
    /^(?:предишни(?:я|ят)|стари(?:я|ят))(?: цвят)?$|^previous colou?r$|^last colou?r$/,
    { kind: 'previousColour' },
  ],
  [
    /^(?:по-|по )(?:прозрачн[оаи]|бледо)$|^more transparent$|^fainter$/,
    { kind: 'opacity', step: -1 },
  ],
  [/^(?:по-|по )плътн[оаи]$|^плътно$|^more solid$|^opaque$/, { kind: 'opacity', step: 1 }],
  [/^молив$|^pencil$/, { kind: 'brush', brush: 'pencil' }],
  [/^химикал(?:ка)?$|^pen$/, { kind: 'brush', brush: 'pen' }],
  [/^маркер$|^marker$/, { kind: 'brush', brush: 'marker' }],
  [/^калиграф(?:ия|ска четка)$|^calligraphy$/, { kind: 'brush', brush: 'calligraphy' }],
  [/^спрей$|^spray$/, { kind: 'brush', brush: 'spray' }],
  [/^неон(?:ова четка)?$|^neon$/, { kind: 'brush', brush: 'neon' }],
  [/^четка(?:та)?$|^brush$/, { kind: 'brush', brush: 'brush' }],
  [/^гума(?:та)?$|^eraser$|^rubber$/, { kind: 'tool', tool: 'eraser' }],
  [/^кофа(?:та)?$|^запълване$|^bucket$|^fill$/, { kind: 'tool', tool: 'fill' }],
  [/^линия$|^права линия$|^line$/, { kind: 'tool', tool: 'line' }],
  [/^фигура$|^форма$|^shape$/, { kind: 'tool', tool: 'shape' }],
  [/^текст$|^text$/, { kind: 'tool', tool: 'text' }],
  [/^пипета$|^капкомер$|^eyedropper$|^picker$/, { kind: 'tool', tool: 'eyedropper' }],
  [/^избор$|^select$/, { kind: 'tool', tool: 'select' }],
  [/^частици$|^particles$/, { kind: 'tool', tool: 'particles' }],
  [/^взрив$|^burst$/, { kind: 'tool', tool: 'burst' }],
  [/^(?:рисуване )?с ръка(?:та)?$|^ръка(?:та)?$|^hand$/, { kind: 'tool', tool: 'hand' }],
  [
    /^пауза$|^спри ръката$|^вдигни(?: молива)?$|^pause$|^lift(?: the pen)?$/,
    { kind: 'hand', action: 'pause' },
  ],
  [/^продължи$|^пусни ръката$|^resume$|^continue$/, { kind: 'hand', action: 'resume' }],
  [/^(?:със? )?щипване$|^pinch$/, { kind: 'hand', action: 'pinch' }],
  [
    /^(?:с )?(?:пръст|показалец|посочване)$|^(?:with )?(?:finger|pointing)$/,
    { kind: 'hand', action: 'point' },
  ],
  [
    /^(?:покажи )?цветове(?:те)?$|^колело(?:то)?(?: с цветове)?$|^colou?rs$|^colou?r wheel$/,
    { kind: 'hand', action: 'wheel' },
  ],
  [/^симетрия$|^огледално$|^symmetry(?: on)?$/, { kind: 'symmetry', on: true }],
  [
    /^без симетрия$|^спри симетрията$|^no symmetry$|^symmetry off$/,
    { kind: 'symmetry', on: false },
  ],
  [
    /^какъв (?:е )?(?:цвят|цветът)$|^какво рисувам$|^what colou?r(?: is it)?$/,
    { kind: 'describe' },
  ],
];

/** Colours not in the drawings' words: white and grey. */
const moreColours: readonly [RegExp, string][] = [
  [/^бял|^white/, '#ffffff'],
  [/^сив|^grey|^gray/, '#8a8a8a'],
];

/**
 * English colours as speech recognition in Bulgarian writes them down ("блу", "грийн"): it hears
 * the sounds and spells them in Cyrillic. Whole words only ("ред" is also a Bulgarian word, but
 * said alone while painting it is the colour).
 */
const spokenEnglish: readonly [RegExp, string][] = [
  [/^ред$/, 'red'],
  [/^блу$/, 'blue'],
  [/^грийн$/, 'green'],
  [/^й?е(?:л|лл)оу$/, 'yellow'],
  [/^ор(?:ин|ан)дж$/, 'orange'],
  [/^пинк$/, 'pink'],
  [/^пър(?:пъ|п)л$/, 'purple'],
  [/^бра(?:у|ун)н?$/, 'brown'],
  [/^бл(?:е|а)к$/, 'black'],
  [/^уайт$/, 'white'],
  [/^гр(?:ей|эй)$/, 'grey'],
];

/** The colour a single word names, in Bulgarian or English (also spelt in Cyrillic). */
function colourOfWord(word: string): string | null {
  const english = spokenEnglish.find(([pattern]) => pattern.test(word))?.[1];
  const said = english ?? word;
  return moreColours.find(([pattern]) => pattern.test(said))?.[1] ?? colourFromWords(said);
}

/** A command in words; null when the words are no short paint command. */
export function paintCommandFromWords(text: string): PaintCommand | null {
  const said = normalise(text);
  if (!said || said.length > 40) return null;
  const size = /^(?:размер|дебелина|size)\s+(\d{1,3})$|^(\d{1,3})\s+(?:пиксела?|px|pixels?)$/.exec(
    said,
  );
  if (size) {
    const value = Number(size[1] ?? size[2]);
    return { kind: 'sizeTo', size: Math.min(biggestSize, Math.max(smallestSize, value)) };
  }
  for (const [pattern, command] of phrases) if (pattern.test(said)) return command;
  // A colour alone: "червено", "синия цвят", "colour red".
  const colour = /^(?:цвят\s+|colou?r\s+)?(\p{L}+)(?:\s+(?:цвят|colou?r))?$/u.exec(said);
  if (colour) {
    const hex = colourOfWord(colour[1]!);
    if (hex) return { kind: 'colour', colour: hex };
  }
  return null;
}

/** A colour mixed `amount` (0–1) of the way to white (step 1) or black (step -1). */
export function shadeColour(hex: string, step: 1 | -1, amount = 0.25): string {
  const { r, g, b } = hexToRgb(hex);
  const target = step > 0 ? 255 : 0;
  const mix = (value: number) => Math.round(value + (target - value) * amount);
  return rgbToHex({ r: mix(r), g: mix(g), b: mix(b) });
}

/** The brush half again as thick, or a third thinner; within the slider's sizes. */
export function nextSize(size: number, step: 1 | -1): number {
  const next =
    step > 0
      ? Math.max(size + 2, Math.round(size * 1.5))
      : Math.min(size - 1, Math.round(size / 1.5));
  return Math.min(biggestSize, Math.max(smallestSize, next));
}

/**
 * The options after a command that changes them (colour, size, see-through, brush, tool,
 * symmetry); null for a command that does not ("пауза", "какъв е цветът"), or one that has
 * nothing to change (no colour before).
 */
export function changeOptions(
  options: PaintOptions,
  command: PaintCommand,
  previousColour: string | null,
): PaintOptions | null {
  const paint = options.paint;
  switch (command.kind) {
    case 'colour':
      return { ...options, paint: { ...paint, color: command.colour } };
    case 'previousColour':
      return previousColour ? { ...options, paint: { ...paint, color: previousColour } } : null;
    case 'shade':
      return { ...options, paint: { ...paint, color: shadeColour(paint.color, command.step) } };
    case 'size':
      return { ...options, paint: { ...paint, size: nextSize(paint.size, command.step) } };
    case 'sizeTo':
      return { ...options, paint: { ...paint, size: command.size } };
    case 'opacity': {
      const opacity = Math.round(
        Math.min(1, Math.max(0.1, paint.opacity + command.step * 0.2)) * 10,
      );
      return { ...options, paint: { ...paint, opacity: opacity / 10 } };
    }
    case 'brush':
      // A brush is for painting: with another tool chosen, the brush tool comes too.
      return {
        ...options,
        brush: command.brush,
        tool: options.tool === 'hand' || options.tool === 'brush' ? options.tool : 'brush',
      };
    case 'tool':
      return { ...options, tool: command.tool };
    case 'symmetry':
      return { ...options, symmetry: command.on };
    default:
      return null;
  }
}
