import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { numbered } from './Blueprint';

/** The three steps of the recognizer, in the order they happen. */
export const engineSteps = ['draw', 'recognize', 'layout'] as const;
export type EngineStep = (typeof engineSteps)[number];

/** The corners the recognizer counts on a box (ShortStraw), in the diagram's units. */
const corners = [
  [40, 28],
  [200, 28],
  [200, 116],
  [40, 116],
] as const;

/**
 * Where blocks snap on the 12-column grid of the layout step: each row's spans, as the layout
 * step turns relative widths into parts of 12.
 */
export const gridRows = [[12], [6, 6], [4, 4, 4]] as const;

/** The left edge and width of a span on the grid of the diagram (12 columns, 8 apart). */
export function spanBox(start: number, span: number): { x: number; width: number } {
  const column = (200 - 11 * 4) / 12;
  return { x: 20 + start * (column + 4), width: span * column + (span - 1) * 4 };
}

/** A small flat drawing of what happens in a step. Decoration: the text says it in words. */
function StepDiagram({ step }: { step: EngineStep }) {
  const { t } = useTranslation();
  if (step === 'draw') {
    return (
      <svg className="ed-diagram" viewBox="0 0 240 144" aria-hidden="true" focusable="false">
        <path
          className="ed-diagram__ink"
          pathLength={1}
          d="M42 31 C92 26 150 33 201 28 C203 58 199 90 203 117 C150 121 96 114 38 119 C40 88 37 58 42 31 Z"
        />
        <path
          className="ed-diagram__ink ed-diagram__ink--late"
          pathLength={1}
          d="M47 36 C100 64 150 90 197 112 M197 34 C150 62 96 92 44 114"
        />
      </svg>
    );
  }
  if (step === 'recognize') {
    return (
      <svg className="ed-diagram" viewBox="0 0 240 144" aria-hidden="true" focusable="false">
        <path
          className="ed-diagram__line"
          pathLength={1}
          d="M40 28 H200 V116 H40 Z M40 28 L200 116 M200 28 L40 116"
        />
        {corners.map(([x, y], index) => (
          <rect
            key={`${x}-${y}`}
            className="ed-diagram__corner"
            x={x - 4}
            y={y - 4}
            width="8"
            height="8"
            style={{ '--i': index } as CSSProperties}
          />
        ))}
        <text className="ed-diagram__label" x="40" y="138">
          {t('landing.how.diagram.corners')}
        </text>
      </svg>
    );
  }
  return (
    <svg className="ed-diagram" viewBox="0 0 240 144" aria-hidden="true" focusable="false">
      {Array.from({ length: 12 }, (_, column) => {
        const { x, width } = spanBox(column, 1);
        return (
          <rect
            key={column}
            className="ed-diagram__column"
            x={x}
            y="12"
            width={width}
            height="108"
          />
        );
      })}
      {gridRows.map((row, rowIndex) => {
        let start = 0;
        return row.map((span, index) => {
          const box = spanBox(start, span);
          start += span;
          return (
            <rect
              key={`${rowIndex}-${index}`}
              className={`ed-diagram__block ed-diagram__block--${rowIndex}`}
              x={box.x}
              y={20 + rowIndex * 34}
              width={box.width}
              height="26"
              style={{ '--i': rowIndex * 3 + index } as CSSProperties}
            />
          );
        });
      })}
      <text className="ed-diagram__label" x="20" y="138">
        {t('landing.how.diagram.columns')}
      </text>
    </svg>
  );
}

/**
 * How a drawing becomes a page, in three numbered steps on a strict grid: drawn, recognized,
 * laid out. Each has a flat diagram, plain words and the method behind it in small type.
 */
export function EngineSteps() {
  const { t } = useTranslation();
  return (
    <ol className="ed-steps" data-reveal>
      {engineSteps.map((step, index) => (
        <li key={step} className="ed-step" style={{ '--i': index } as CSSProperties}>
          <span className="ed-step__no" aria-hidden="true">
            {numbered(index)}
          </span>
          <StepDiagram step={step} />
          <h3 className="ed-step__title">{t(`landing.how.steps.${step}.title`)}</h3>
          <p className="ed-step__text">{t(`landing.how.steps.${step}.text`)}</p>
          <p className="ed-step__spec">{t(`landing.how.steps.${step}.spec`)}</p>
        </li>
      ))}
    </ol>
  );
}
