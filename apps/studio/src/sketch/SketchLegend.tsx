import { registry } from '@ssb/blocks';
import { BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { blockTypeName } from '../editor/blockLabels';
import { type LegendEntry, legendEntries, signaturePaths, signatureWords } from './legend';
import { DrawnIcon } from '../art/DrawnIcon';

/** One sign of the legend: drawn small (for the eyes only), said in words, and the block it becomes. */
export function LegendItem({ entry: { type, signature } }: { entry: LegendEntry }) {
  const { t, i18n } = useTranslation();
  return (
    <li>
      <svg
        className="sketch-legend__symbol"
        viewBox="0 0 96 64"
        aria-hidden="true"
        focusable="false"
      >
        {signaturePaths(signature).map((path) => (
          <path
            key={path.d}
            d={path.d}
            className={
              path.faint ? 'sketch-legend__page' : path.thick ? 'sketch-legend__thick' : undefined
            }
          />
        ))}
      </svg>
      <span className="sketch-legend__words">
        <span className="sketch-legend__drawing">{signatureWords(t, signature)}</span>
        <span className="sketch-legend__block">
          {t('sketch.legend.becomes', { name: blockTypeName(type, i18n.language) })}
        </span>
      </span>
    </li>
  );
}

/** A key for a sign of the legend (a block may be drawn in more than one way). */
export const legendKey = ({ type, signature }: LegendEntry) =>
  `${type}-${signature.shape}-${signature.contains ?? ''}-${signature.position ?? ''}-${signature.size ?? ''}`;

/**
 * "Как се рисува": every symbol the meaning rules know, drawn and said in words, with the block
 * it becomes. Built from the block definitions, so it always matches the rules (A13). A native
 * <details>, so it opens and closes with the keyboard and screen readers know its state.
 */
export function SketchLegend() {
  const { t } = useTranslation();
  const entries = legendEntries(registry);

  return (
    <details className="sketch-legend">
      <summary className="sketch-legend__summary">
        <DrawnIcon name="sketch-legend" icon={BookOpen} />
        {t('sketch.legend.title')}
      </summary>
      <p className="sketch-legend__intro">{t('sketch.legend.intro')}</p>
      <ul className="sketch-legend__list">
        {entries.map((entry) => (
          <LegendItem key={legendKey(entry)} entry={entry} />
        ))}
      </ul>
    </details>
  );
}
