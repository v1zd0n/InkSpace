/**
 * Drawn pictures of the tools, the brushes and the editor's modes, in the style of the desk
 * (docs/landing/atelier.md, round 3). Each one is optional: until its file is in media/, the
 * button shows its line icon. Every picture is decoration; the button says its name in words.
 */
const files = import.meta.glob<string>('./media/*.webp', { eager: true, import: 'default' });

/** The picture of a tool (`tool-brush`), a brush (`brush-neon`) or a mode (`mode-paint`). */
export function toolPicture(name: string): string | undefined {
  return files[`./media/${name}.webp`];
}
