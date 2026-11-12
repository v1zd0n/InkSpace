import type { DrawingChange } from '../../editor/assistant/drawingParts';

/**
 * Changes of a drawing said in words – "премести ракетата наляво", "make the cat bigger",
 * "оцвети слънцето в жълто" – read without the assistant, so they work offline and at once.
 * Words that are no such change give null (the assistant then reads them).
 */

const colourWords: readonly [RegExp, string][] = [
  [/червен|red/, '#e63946'],
  [/оранжев|orange/, '#f77f00'],
  [/жълт|yellow/, '#f4c430'],
  [/зелен|green/, '#2a9d8f'],
  [/син|blue/, '#1d4ed8'],
  [/лилав|виолетов|purple|violet/, '#7b2cbf'],
  [/розов|pink/, '#ff69b4'],
  [/кафяв|brown/, '#8d5524'],
  [/черен|черн|black/, '#2a2522'],
];

/** Whether words ask for something to be drawn ("нарисувай ракета", "draw a cat"). */
export function asksToDraw(text: string): boolean {
  return /нарисувай|начертай|рисувай|скицирай|draw|sketch/i.test(text);
}

/** A colour named in words, as `#rrggbb`; null for none. */
export function colourFromWords(text: string): string | null {
  const said = text.toLowerCase();
  return colourWords.find(([words]) => words.test(said))?.[1] ?? null;
}

/** The drawing a request names: the one whose name begins one of its words. */
export function namedDrawing(text: string, names: readonly { id: string; name: string }[]) {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return (
    names.find(({ name }) => {
      const stem = name.toLowerCase().slice(0, Math.max(3, name.length - 2));
      return words.some((word) => word.startsWith(stem));
    }) ?? null
  );
}

/** A change of a drawing in words; null when the words ask for none. */
export function drawingChangeFromWords(
  text: string,
  names: readonly { id: string; name: string }[],
): DrawingChange | null {
  if (names.length === 0) return null;
  const said = text.toLowerCase();
  // Website requests must not move/recolour the selected animal just because paint is open.
  if (
    /хедър|хедер|header|навигац|меню|footer|футър|колонтитул|заглави|шрифт|сайта|страниц|секци|раздел|бутон|формат|формата|heading|website|web page|section|button|font|navigation/.test(
      said,
    )
  )
    return null;
  // Do not execute just the first clause of a creative request locally. The model needs the
  // complete instruction, including added details and changes to a part of the drawing.
  if (
    asksToDraw(said) ||
    /добави|добавете|шапк|очите|опашк|крил|add\b|eyes|tail|wings|hat\b|\sи\s|\sand\s/.test(said)
  )
    return null;
  const target = namedDrawing(said, names)?.id;
  const withTarget = (change: DrawingChange): DrawingChange =>
    target ? { ...change, target } : change;
  const far = /много|доста|far|a lot/.test(said);
  const step = far ? 240 : 80;

  if (/премести|мести|сложи|move|put/.test(said)) {
    if (/ляво|left/.test(said)) return withTarget({ change: 'left', amount: step });
    if (/дясно|right/.test(said)) return withTarget({ change: 'right', amount: step });
    if (/горе|нагоре|up\b|top/.test(said)) return withTarget({ change: 'up', amount: step });
    if (/долу|надолу|down|bottom/.test(said)) return withTarget({ change: 'down', amount: step });
  }
  if (/по-голям|уголеми|увеличи|bigger|larger|enlarge/.test(said)) {
    return withTarget({ change: 'bigger', amount: far ? 1.8 : 1.3 });
  }
  if (/по-малк|смали|намали|smaller|shrink/.test(said)) {
    return withTarget({ change: 'smaller', amount: far ? 1.8 : 1.3 });
  }
  if (/завърти|обърни|rotate|turn/.test(said)) {
    const degrees = /(\d+)/.exec(said)?.[1];
    return withTarget({ change: 'rotate', amount: degrees ? Number(degrees) : 30 });
  }
  if (/оцвети|боядисай|направи я|направи го|colou?r|paint it|make it/.test(said)) {
    const color = colourFromWords(said);
    if (color) return withTarget({ change: 'recolor', color });
  }
  if (/изтрий|махни|премахни|delete|remove|erase/.test(said) && target) {
    return { change: 'remove', target };
  }
  return null;
}
