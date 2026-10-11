import { type ShapeKind, shapeKinds } from '@ssb/sketch';
import { Plus } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { SketchSymbol } from '../components/SketchSymbol';
import { shapeName } from './sketchTexts';

/**
 * Ready-made shapes for people who cannot draw (or prefer the keyboard): each button puts a
 * perfect shape on the sheet and moves focus to it, where the arrow keys move and resize it.
 */
export function ShapePalette({
  onAdd,
  keysHelpId,
}: {
  onAdd(kind: ShapeKind): void;
  keysHelpId: string;
}) {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="sketch-palette">
      <h2 id={headingId} className="sketch-palette__title">
        {t('sketch.palette.title')}
      </h2>
      <p className="sketch-palette__help">{t('sketch.palette.help')}</p>
      <ul className="sketch-palette__list">
        {shapeKinds.map((kind) => (
          <li key={kind}>
            <button type="button" className="sketch-palette__shape" onClick={() => onAdd(kind)}>
              <SketchSymbol kind={kind} />
              <span className="sketch-palette__name">
                <Plus className="icon" aria-hidden="true" />
                {shapeName(t, kind)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p id={keysHelpId} className="sketch-palette__keys">
        {t('sketch.palette.keys')}
      </p>
    </section>
  );
}
