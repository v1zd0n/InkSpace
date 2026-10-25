import { colorFamily, type PaintSummary, shapeKinds } from '@ssb/paint';
import type { TFunction } from 'i18next';

/**
 * The marks on the painting in words – the strokes, lines, shapes, fills, texts and colours – or
 * null when there are none.
 */
export function describeMarks(t: TFunction, summary: PaintSummary): string | null {
  const parts: string[] = [];
  if (summary.strokes) parts.push(t('paint.describe.strokes', { count: summary.strokes }));
  if (summary.lines) parts.push(t('paint.describe.lines', { count: summary.lines }));
  const shapes = shapeKinds
    .filter((kind) => summary.shapes[kind])
    .map((kind) => t(`paint.describe.shapes.${kind}`, { count: summary.shapes[kind] }));
  if (shapes.length) parts.push(shapes.join(', '));
  if (summary.fills) parts.push(t('paint.describe.fills', { count: summary.fills }));
  if (summary.bursts) parts.push(t('paint.describe.bursts', { count: summary.bursts }));
  if (summary.swarms) parts.push(t('paint.describe.swarms', { count: summary.swarms }));
  if (summary.pictures) parts.push(t('paint.describe.pictures', { count: summary.pictures }));
  for (const text of summary.texts) parts.push(t('paint.describe.text', { text }));
  if (parts.length === 0) return null;
  const families = [
    ...new Set(summary.colors.map((color) => t(`paint.colours.${colorFamily(color)}`))),
  ];
  const colours = families.length
    ? ` ${t('paint.describe.colours', { list: families.join(', ') })}`
    : '';
  return `${t('paint.describe.on', { list: parts.join('; ') })}${colours}`;
}

/**
 * What is on the painting, in words, for screen readers and for the AI that suggests its
 * description: its size and background, then its marks.
 */
export function describePainting(
  t: TFunction,
  summary: PaintSummary,
  { width, height, background }: { width: number; height: number; background: string },
): string {
  const size = t(
    background === 'transparent' ? 'paint.describe.sizeTransparent' : 'paint.describe.size',
    {
      width,
      height,
      colour: background === 'transparent' ? '' : t(`paint.backgrounds.${colorFamily(background)}`),
    },
  );
  return `${size} ${describeMarks(t, summary) ?? t('paint.describe.empty')}`;
}
