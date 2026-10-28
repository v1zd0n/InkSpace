/**
 * The drawn icons of the studio (src/art/icons, cut from the icon sheets): the sections, the
 * tools and brushes, and the editor's buttons. Each one is optional – until its file is there, a
 * button shows its line icon. Every icon is decoration; the button says its name in words.
 */
const files = import.meta.glob<string>('./icons/*.webp', { eager: true, import: 'default' });

/** The drawn icon of a name (`tool-brush`, `mode-paint`, `editor-publish`), if there is one. */
export function drawnIcon(name: string): string | undefined {
  return files[`./icons/${name}.webp`];
}
