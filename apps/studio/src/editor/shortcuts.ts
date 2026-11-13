/**
 * The keys of the editor in one place: the notebook's chapter of keys and the "Клавишни
 * комбинации" dialog (`?`) both list them. Each has its words in `editor.notebook.keys.<id>`.
 */

export const shortcutGroups = ['everywhere', 'blocks', 'sketch', 'paint'] as const;
export type ShortcutGroup = (typeof shortcutGroups)[number];

/** The keys, in the order they are explained, each with where it works. */
export const shortcuts = [
  { id: 'help', group: 'everywhere' },
  { id: 'describe', group: 'everywhere' },
  { id: 'voice', group: 'everywhere' },
  { id: 'undo', group: 'everywhere' },
  { id: 'redo', group: 'everywhere' },
  { id: 'escape', group: 'everywhere' },
  { id: 'notebook', group: 'everywhere' },
  { id: 'review', group: 'blocks' },
  { id: 'layers', group: 'blocks' },
  { id: 'layersEdit', group: 'blocks' },
  { id: 'sketchShape', group: 'sketch' },
  { id: 'paintCursor', group: 'paint' },
  { id: 'paintPen', group: 'paint' },
  { id: 'paintCopy', group: 'paint' },
] as const satisfies readonly { id: string; group: ShortcutGroup }[];

export type ShortcutId = (typeof shortcuts)[number]['id'];

/** The ids of the keys, in order (the notebook's chapter). */
export const shortcutIds: readonly ShortcutId[] = shortcuts.map((shortcut) => shortcut.id);

/** The keys of one group, in order. */
export function shortcutsOf(group: ShortcutGroup): ShortcutId[] {
  return shortcuts.filter((shortcut) => shortcut.group === group).map((shortcut) => shortcut.id);
}

/**
 * Whether a key press asks for the list of keys: `?` alone, while focus is not where typing a
 * question mark means something (a field, a text area, editable text).
 */
export function asksForShortcuts(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
}): boolean {
  if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target as HTMLElement | null;
  if (!target || typeof target.closest !== 'function') return true;
  return !target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}
