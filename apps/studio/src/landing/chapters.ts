/** The chapters of the start page, in order, with the ids the menu links to. */
export const chapters = ['start', 'how', 'try', 'tools', 'everyone', 'gallery', 'faq'] as const;
export type Chapter = (typeof chapters)[number];
export const chapterId = (chapter: Chapter) => `chapter-${chapter}`;

/** Two digits, as the chapters and steps are numbered: 1 → "01". */
export const numbered = (index: number) => String(index + 1).padStart(2, '0');
