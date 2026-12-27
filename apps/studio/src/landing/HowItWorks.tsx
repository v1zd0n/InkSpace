import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SketchSymbol, sketchSymbols } from '../components/SketchSymbol';
import { art, washi } from './art';
import { numbered } from './chapters';
import { sketchStrokes } from './sketch';

const at = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

/**
 * The little site the sketch becomes, block by block as each is drawn. `delays` say when each
 * block appears (seconds); decoration – the words around it say what it shows.
 */
export function MiniSite({ delays = [2.05, 3.9, 5.15, 5.85] }: { delays?: readonly number[] }) {
  const [heading = 0, image = 0, text = 0, button = 0] = delays;
  return (
    <span className="mini-site" aria-hidden="true">
      <span className="mini-site__nav">
        <span className="mini-site__logo" />
        <span className="mini-site__links">
          <span />
          <span />
          <span />
        </span>
      </span>
      <span className="mini-site__heading" style={at(heading)} />
      <span className="mini-site__image" style={at(image)}>
        <span className="mini-site__sun" />
        <span className="mini-site__hill" />
      </span>
      <span className="mini-site__text" style={at(text)}>
        <span />
        <span />
        <span />
      </span>
      <span className="mini-site__button" style={at(button)} />
    </span>
  );
}

export const howSteps = ['draw', 'recognize', 'layout'] as const;
export type HowStep = (typeof howSteps)[number];

/** The boxes the studio finds in the sketch (its 300 × 400 page), dashed on the tracing paper. */
export const foundBoxes = [
  { kind: 'heading', x: 26, y: 44, width: 196, height: 24 },
  { kind: 'image', x: 26, y: 78, width: 250, height: 138 },
  { kind: 'text', x: 26, y: 232, width: 236, height: 50 },
  { kind: 'button', x: 26, y: 304, width: 130, height: 56 },
] as const;

/** The sketch drawn on squared paper, as it is drawn when the station comes into view. */
function DrawnSheet({ children }: { children?: ReactNode }) {
  return (
    <span className="station__sheet">
      <svg className="sketch sketch--station" viewBox="0 0 300 400" focusable="false">
        {sketchStrokes.map((stroke, index) => (
          <path
            key={stroke.d}
            className={stroke.thick ? 'sketch__line sketch__line--thick' : 'sketch__line'}
            d={stroke.d}
            pathLength={1}
            style={{ '--d': `${0.2 + index * 0.18}s`, '--length': '0.5s' } as CSSProperties}
          />
        ))}
      </svg>
      {children}
    </span>
  );
}

/** What a station shows: the sketch, the sketch recognized under tracing paper, the page. */
function StationArt({ step }: { step: HowStep }) {
  const { t } = useTranslation();
  if (step === 'draw') {
    return (
      <span className="station__art" aria-hidden="true">
        <DrawnSheet />
        <img
          loading="lazy"
          className="station__pencil"
          src={art.pencilGraphite}
          alt=""
          width={347}
          height={62}
        />
      </span>
    );
  }
  if (step === 'recognize') {
    return (
      <span className="station__art" aria-hidden="true">
        <DrawnSheet>
          <span className="station__tracing">
            <svg className="station__found" viewBox="0 0 300 400" focusable="false">
              {foundBoxes.map((box, index) => (
                <g key={box.kind} style={{ '--i': index } as CSSProperties}>
                  <rect x={box.x} y={box.y} width={box.width} height={box.height} rx="6" />
                  <text x={box.x + 4} y={box.y - 6}>
                    {t(`landing.how.labels.${box.kind}`)}
                  </text>
                </g>
              ))}
            </svg>
          </span>
        </DrawnSheet>
      </span>
    );
  }
  return (
    <span className="station__art" aria-hidden="true">
      <span className="station__tablet">
        <img loading="lazy" src={art.tablet} alt="" width={782} height={621} />
        <span className="station__screen">
          <MiniSite delays={[0.3, 0.5, 0.7, 0.9]} />
        </span>
      </span>
    </span>
  );
}

/** A hand-drawn arrow from one station to the next. */
function Arrow() {
  return (
    <svg className="station-arrow" viewBox="0 0 120 60" aria-hidden="true" focusable="false">
      <path d="M6 40 C34 10 74 8 106 28" pathLength={1} />
      <path d="M92 16 L108 29 L90 38" pathLength={1} />
    </svg>
  );
}

/**
 * Chapter 2 on a green cutting mat: the same sketch at three stations – drawn, recognized under
 * tracing paper with what each shape is, laid out as a page on a tablet – joined by drawn arrows,
 * each with an index card that says it in words. Under them the language of the sketch: one card
 * per symbol.
 */
export function HowItWorks({ head, legendHead }: { head: ReactNode; legendHead: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="mat">
      <span className="mat__ruler" aria-hidden="true" />
      {head}
      <ol className="stations" data-reveal>
        {howSteps.map((step, index) => (
          <li
            key={step}
            className={`station station--${step}`}
            style={{ '--i': index } as CSSProperties}
          >
            <StationArt step={step} />
            {index < howSteps.length - 1 && <Arrow />}
            <div className="station__card card">
              <span className="station__no" aria-hidden="true">
                {numbered(index)}
              </span>
              <h3 className="station__title">{t(`landing.how.steps.${step}.title`)}</h3>
              <p className="station__text">{t(`landing.how.steps.${step}.text`)}</p>
              <p className="station__spec">{t(`landing.how.steps.${step}.spec`)}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="legend-wrap">
        {legendHead}
        <ul className="legend" data-reveal>
          {sketchSymbols.map((kind, index) => (
            <li key={kind} className="legend__card card" style={{ '--i': index } as CSSProperties}>
              <img
                loading="lazy"
                className="legend__tape"
                src={washi[index % washi.length]}
                alt=""
                width={1000}
                height={240}
              />
              <SketchSymbol kind={kind} />
              <span className="legend__name">{t(`landing.legend.items.${kind}.name`)}</span>
              <span className="legend__how">{t(`landing.legend.items.${kind}.how`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
