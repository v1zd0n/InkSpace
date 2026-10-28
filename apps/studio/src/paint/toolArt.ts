import { drawnIcon } from '../art/drawnIcons';

/** The drawn picture of a tool (`tool-brush`), a brush (`brush-neon`) or a mode (`mode-paint`). */
export function toolPicture(name: string): string | undefined {
  return drawnIcon(name);
}
