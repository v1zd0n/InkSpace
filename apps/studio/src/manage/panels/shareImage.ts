import { iconInitial } from './SiteIcon';

/** The size social networks show best (Open Graph, 1.91 : 1). */
export const shareSize = { width: 1200, height: 630 } as const;

/** What the picture for sharing is made of: the site's name, a line about it and its theme. */
export interface ShareLook {
  name: string;
  description: string;
  language: string;
  primary: string;
  background: string;
  text: string;
  /** The CSS font family of the theme's headings, for the name. */
  font: string;
}

/**
 * The words of `text` in lines no wider than `maxWidth` (as `measure` says), at most `maxLines`;
 * what does not fit ends the last line with "…".
 */
export function wrapLines(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = word;
    if (lines.length === maxLines) {
      // More words are left: the last line says so.
      lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
      return lines;
    }
  }
  if (line) lines.push(line);
  return lines;
}

type Drawing = Pick<
  CanvasRenderingContext2D,
  'fillRect' | 'fillText' | 'measureText' | 'beginPath' | 'arc' | 'fill'
> & {
  fillStyle: CanvasRenderingContext2D['fillStyle'];
  font: string;
  textBaseline: CanvasTextBaseline;
  globalAlpha: number;
};

/**
 * Draws the picture for sharing: the theme's background, a band and two circles in its primary
 * colour, the badge with the first letter, the name large and the line about the site under it.
 */
export function drawShareImage(drawing: Drawing, look: ShareLook): void {
  const { width, height } = shareSize;
  const left = 96;
  drawing.fillStyle = look.background;
  drawing.fillRect(0, 0, width, height);

  // Decoration in the primary colour: soft circles in a corner and a band below.
  drawing.fillStyle = look.primary;
  drawing.globalAlpha = 0.12;
  drawing.beginPath();
  drawing.arc(width - 120, 110, 260, 0, Math.PI * 2);
  drawing.fill();
  drawing.beginPath();
  drawing.arc(width - 40, height - 40, 160, 0, Math.PI * 2);
  drawing.fill();
  drawing.globalAlpha = 1;
  drawing.fillRect(0, height - 28, width, 28);

  // The badge with the first letter, as the site's icon.
  drawing.fillRect(left, 80, 96, 96);
  drawing.fillStyle = look.background;
  drawing.font = `700 60px ${look.font}`;
  drawing.textBaseline = 'middle';
  const initial = iconInitial(look.name, look.language);
  drawing.fillText(initial, left + 48 - drawing.measureText(initial).width / 2, 130);

  drawing.fillStyle = look.text;
  drawing.textBaseline = 'alphabetic';
  drawing.font = `700 76px ${look.font}`;
  const nameLines = wrapLines(
    look.name,
    width - left * 2,
    (line) => drawing.measureText(line).width,
    2,
  );
  let y = 300;
  for (const line of nameLines) {
    drawing.fillText(line, left, y);
    y += 88;
  }

  drawing.font = '400 36px system-ui, sans-serif';
  drawing.globalAlpha = 0.8;
  const lines = wrapLines(
    look.description,
    width - left * 2,
    (line) => drawing.measureText(line).width,
    3,
  );
  y += 8;
  for (const line of lines) {
    drawing.fillText(line, left, y);
    y += 50;
  }
  drawing.globalAlpha = 1;
}

/** The picture for sharing as a PNG, drawn in the browser (the theme's fonts loaded first). */
export async function makeShareImage(look: ShareLook): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = shareSize.width;
  canvas.height = shareSize.height;
  const drawing = canvas.getContext('2d');
  if (!drawing) throw new Error('No canvas');
  try {
    await document.fonts.load(`700 76px ${look.font}`);
  } catch {
    // A font that does not load leaves the system font; the picture is still fine.
  }
  drawShareImage(drawing, look);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'),
  );
}
