import type { BlockRegistry, SketchShape, SketchSignature } from '@ssb/blocks';
import type { TFunction } from 'i18next';

/** One line of the "how to draw" legend: a sketch signature of a block type. */
export interface LegendEntry {
  type: string;
  signature: SketchSignature;
}

/**
 * Every sketch signature of every block, strongest first within a block. It is read from the
 * same definitions as the meaning rules (A13), so the legend always matches what is recognized.
 */
export function legendEntries(registry: BlockRegistry): LegendEntry[] {
  return registry
    .all()
    .flatMap((definition) =>
      [...definition.sketch]
        .sort((a, b) => b.score - a.score)
        .map((signature) => ({ type: definition.type, signature })),
    );
}

type Gender = 'm' | 'f' | 'pl';

const genders: Record<SketchShape, Gender> = {
  rectangle: 'm',
  circle: 'm',
  line: 'f',
  'thick-line': 'f',
  underline: 'f',
  x: 'm',
  zigzag: 'm',
  triangle: 'm',
  checkmark: 'f',
  hamburger: 'pl',
};

/**
 * The signature in words, e.g. "Малък широк правоъгълник" or "Правоъгълник по цялата ширина,
 * най-горе на страницата, с линия вътре". Bulgarian adjectives agree with the shape's gender.
 */
export function signatureWords(t: TFunction, signature: SketchSignature): string {
  const gender = genders[signature.shape];
  const adjectives = [
    signature.size && t(`sketch.legend.adjectives.${signature.size}_${gender}`),
    signature.aspect &&
      !signature.fullWidth &&
      t(`sketch.legend.adjectives.${signature.aspect}_${gender}`),
  ].filter(Boolean);
  const noun = t(`sketch.legend.shapes.${signature.shape}`);
  const head = [...adjectives, noun].join(' ');
  const details = [
    signature.fullWidth && t('sketch.legend.fullWidth'),
    signature.position && t(`sketch.legend.position.${signature.position}`),
  ].filter(Boolean);
  const contains = signature.contains
    ? ` ${t(`sketch.legend.contains.${signature.contains}`)}`
    : '';
  const text = [head, ...details].join(', ') + (details.length && contains ? ',' : '') + contains;
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Path data of one shape drawn in a frame of the 96 × 64 symbol. */
function shapePath(shape: SketchShape, { x, y, width, height }: Frame): string {
  const right = x + width;
  const bottom = y + height;
  const middle = y + height / 2;
  switch (shape) {
    case 'rectangle':
      return `M${x} ${y} L${right} ${y} L${right} ${bottom} L${x} ${bottom} Z`;
    case 'circle': {
      const radius = Math.min(width, height) / 2;
      const cx = x + width / 2;
      return `M${cx - radius} ${middle} a${radius} ${radius} 0 1 0 ${radius * 2} 0 a${radius} ${radius} 0 1 0 ${-radius * 2} 0`;
    }
    case 'line':
    case 'thick-line':
      return `M${x} ${middle} L${right} ${middle}`;
    case 'underline':
      return `${zigzag(x, middle - 6, width, 4)} M${x} ${middle + 8} L${right} ${middle + 8}`;
    case 'x':
      return `M${x} ${y} L${right} ${bottom} M${right} ${y} L${x} ${bottom}`;
    case 'zigzag':
      return [middle - height / 4, middle + height / 4]
        .map((row) => zigzag(x, row, width, 4))
        .join(' ');
    case 'triangle':
      return `M${x + width * 0.3} ${y} L${x + width * 0.75} ${middle} L${x + width * 0.3} ${bottom} Z`;
    case 'checkmark':
      return `M${x} ${middle} L${x + width * 0.35} ${bottom} L${right} ${y}`;
    case 'hamburger':
      return [y, middle, bottom].map((row) => `M${x} ${row} L${right} ${row}`).join(' ');
  }
}

function zigzag(x: number, y: number, width: number, amplitude: number): string {
  const teeth = Math.max(2, Math.round(width / 8));
  const step = width / teeth;
  const points = Array.from(
    { length: teeth + 1 },
    (_, i) => `${x + i * step} ${y + (i % 2 ? -amplitude : amplitude)}`,
  );
  return `M${points.join(' L')}`;
}

/** Where the main shape of a signature sits in the 96 × 64 symbol. */
function mainFrame(signature: SketchSignature): Frame {
  if (signature.fullWidth) {
    return { x: 6, y: signature.position === 'bottom' ? 42 : 6, width: 84, height: 16 };
  }
  if (signature.shape === 'circle') {
    const size = signature.size === 'small' ? 24 : 44;
    return { x: 48 - size / 2, y: 32 - size / 2, width: size, height: size };
  }
  if (signature.shape === 'hamburger') return { x: 30, y: 18, width: 36, height: 28 };
  if (signature.shape === 'thick-line' || signature.shape === 'line') {
    return { x: 20, y: 28, width: 56, height: 8 };
  }
  if (signature.size === 'small') return { x: 26, y: 22, width: 44, height: 20 };
  if (signature.size === 'large') return { x: 6, y: 6, width: 84, height: 52 };
  if (signature.aspect === 'wide') return { x: 14, y: 20, width: 68, height: 24 };
  return { x: 14, y: 8, width: 68, height: 48 };
}

/** The drawing of a signature: its shape, the mark inside, and the page edge for top or bottom. */
export function signaturePaths(
  signature: SketchSignature,
): { d: string; thick: boolean; faint: boolean }[] {
  const frame = mainFrame(signature);
  const paths = [
    { d: shapePath(signature.shape, frame), thick: signature.shape === 'thick-line', faint: false },
  ];
  if (signature.contains) {
    const inner = {
      x: frame.x + frame.width * 0.2,
      y: frame.y + frame.height * 0.22,
      width: frame.width * 0.6,
      height: frame.height * 0.56,
    };
    paths.push({ d: shapePath(signature.contains, inner), thick: false, faint: false });
  }
  if (signature.position) {
    // The rest of the page, faint, so "top" and "bottom" can be seen.
    paths.push({ d: 'M4 4 L92 4 L92 60 L4 60 Z', thick: false, faint: true });
  }
  return paths;
}
