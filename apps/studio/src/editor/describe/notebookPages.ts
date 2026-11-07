/**
 * The chapters of the notebook "Опиши страницата", in order: the page in words first, then how
 * the editor is used – the drawn signs, the sketch tools, the pen's gestures, the voice and the
 * keyboard.
 */
export const notebookChapters = ['page', 'drawing', 'tools', 'gestures', 'voice', 'keys'] as const;
export type NotebookChapter = (typeof notebookChapters)[number];

/** One page of the notebook: a chapter, or a part of a long one (items `from` to `to`, not `to`). */
export interface NotebookPage {
  chapter: NotebookChapter;
  /** Which page of its chapter (1 for the first), and how many the chapter has. */
  part: number;
  parts: number;
  from: number;
  to: number;
}

/**
 * The pages of the notebook: each chapter with its items (`counts`), split so no page holds more
 * than `perPage` of them. A chapter without a limit (or without items) is one page.
 */
export function notebookPages(
  counts: Record<NotebookChapter, number>,
  perPage: Partial<Record<NotebookChapter, number>>,
): NotebookPage[] {
  return notebookChapters.flatMap((chapter) => {
    const count = counts[chapter];
    const size = perPage[chapter] ?? count;
    const parts = size > 0 ? Math.max(1, Math.ceil(count / size)) : 1;
    return Array.from({ length: parts }, (_, index) => ({
      chapter,
      part: index + 1,
      parts,
      from: index * size,
      to: Math.min(count, (index + 1) * size),
    }));
  });
}

/** The first page of a chapter. */
export function chapterStart(pages: readonly NotebookPage[], chapter: NotebookChapter): number {
  return Math.max(
    0,
    pages.findIndex((page) => page.chapter === chapter),
  );
}

/**
 * The page a key turns to from `current`, or null when the key does not turn pages (or there is
 * no page that way). Page Down and Page Up always turn; the arrows only when `arrows` (not while
 * a control that uses them – a choice, a field – has the focus); Home and End go to the first and
 * the last page, with Ctrl.
 */
export function turnByKey(
  key: string,
  { ctrlKey }: { ctrlKey: boolean },
  current: number,
  total: number,
  arrows: boolean,
): number | null {
  const next =
    key === 'PageDown' || (arrows && key === 'ArrowRight')
      ? current + 1
      : key === 'PageUp' || (arrows && key === 'ArrowLeft')
        ? current - 1
        : ctrlKey && key === 'Home'
          ? 0
          : ctrlKey && key === 'End'
            ? total - 1
            : null;
  if (next === null || next < 0 || next >= total || next === current) return null;
  return next;
}
