import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { art } from './art';
import { chapterId } from './chapters';
import { CoffeeSpill } from './CoffeeSpill';
import { useLandingMotion } from './motion';
import { pencilRest, sketchDone, sketchLabels, sketchStrokes } from './sketch';

const at = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;
const deep = (depth: number) => ({ '--depth': depth }) as CSSProperties;

/** Where the pointer is over an area, from −1 to 1 each way, 0 in the middle. */
export function pointerOffset(
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  x: number,
  y: number,
): { x: number; y: number } {
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  return {
    x: clamp(((x - rect.left) / Math.max(rect.width, 1)) * 2 - 1),
    y: clamp(((y - rect.top) / Math.max(rect.height, 1)) * 2 - 1),
  };
}

/** The things on the desk shift a little with the mouse, the nearer ones more (parallax). */
function useDeskParallax(area: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const element = area.current;
    if (!element || !enabled) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const offset = pointerOffset(element.getBoundingClientRect(), event.clientX, event.clientY);
      element.style.setProperty('--px', offset.x.toFixed(3));
      element.style.setProperty('--py', offset.y.toFixed(3));
    };
    element.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      element.removeEventListener('pointermove', onMove);
      element.style.removeProperty('--px');
      element.style.removeProperty('--py');
    };
  }, [area, enabled]);
}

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

/**
 * The page sketch, drawn line by line while a pencil follows each line (SVG animateMotion), then
 * labelled with what the studio recognized. With less motion it is simply drawn, the pencil
 * resting beside it.
 */
export function SketchDrawing({ still, labels = true }: { still: boolean; labels?: boolean }) {
  const { t } = useTranslation();
  const last = sketchStrokes.at(-1)!;
  return (
    <svg className="sketch" viewBox="0 0 300 400" aria-hidden="true" focusable="false">
      {sketchStrokes.map((stroke) => (
        <path
          key={`${stroke.d}`}
          className={stroke.thick ? 'sketch__line sketch__line--thick' : 'sketch__line'}
          d={stroke.d}
          pathLength={1}
          style={{ '--d': `${stroke.start}s`, '--length': `${stroke.duration}s` } as CSSProperties}
        />
      ))}
      {labels &&
        sketchLabels.map((label) => (
          <text
            key={label.kind}
            className="sketch__label"
            x={label.x}
            y={label.y}
            style={at(sketchDone + 0.2)}
          >
            {t(`landing.how.labels.${label.kind}`)}
          </text>
        ))}
      <g
        className="sketch__pencil"
        transform={still ? `translate(${pencilRest[0]} ${pencilRest[1]})` : undefined}
      >
        <image href={art.pencilBig} x={-5.4} y={-84} width={90} height={90}>
          {!still &&
            sketchStrokes.map((stroke) => (
              <animateMotion
                key={stroke.d}
                begin={`${stroke.start}s`}
                dur={`${stroke.duration}s`}
                fill="freeze"
                path={stroke.d}
              />
            ))}
          {!still && (
            <animateMotion
              begin={`${sketchDone + 0.1}s`}
              dur="0.6s"
              fill="freeze"
              path={`M${last.from[0]} ${last.from[1]} L${pencilRest[0]} ${pencilRest[1]}`}
            />
          )}
        </image>
      </g>
    </svg>
  );
}

/**
 * Chapter 1: the open sketchbook on the desk. Its cover swings open; on the left page a pencil
 * draws a web page, on the right page the same page appears as a site. Beside it a paper sign
 * with the title and the way in, and around it the things of a designer's desk – a lamp, pencils,
 * an eraser, a sharpener, a ruler, and a cup of coffee that is about to tip over.
 */
export function Hero({
  titleId,
  actions,
  tools,
}: {
  titleId: string;
  actions: ReactNode;
  tools: ReactNode;
}) {
  const { t } = useTranslation();
  const { still } = useLandingMotion();
  const heroRef = useRef<HTMLElement>(null);
  useDeskParallax(heroRef, !still);

  return (
    <section
      ref={heroRef}
      id={chapterId('start')}
      data-chapter
      className="hero"
      aria-labelledby={titleId}
    >
      <span className="hero__light" aria-hidden="true" />
      <p className="ribbon">{t('landing.badge')}</p>
      <div className="hero__inner">
        <div className="hero__sign paper">
          <img className="tape tape--left" src={art.washiCoral} alt="" />
          <img className="tape tape--right" src={art.washiGold} alt="" />
          <p className="hand hero__kicker">{t('landing.hero.kicker')}</p>
          <div id={titleId}>
            <PageHeading className="hero__title">
              <span className="hero__title-line">{t('landing.hero.titleLead')}</span>{' '}
              <span className="hero__title-line hero__title-line--accent">
                {t('landing.hero.titleTail')}
              </span>
            </PageHeading>
          </div>
          <p className="hero__lead">{t('landing.hero.lead')}</p>
          {actions}
          {tools}
        </div>

        <div className="hero__desk">
          <img
            className="prop prop--lamp"
            src={art.lamp}
            alt=""
            width={264}
            height={240}
            style={deep(4)}
          />
          <img
            className="prop prop--ruler"
            src={art.ruler}
            alt=""
            width={452}
            height={101}
            style={deep(6)}
          />
          <div className="sketchbook">
            <img
              className="sketchbook__spread"
              src={art.sketchbookSpread}
              alt=""
              width={918}
              height={709}
            />
            <div className="sketchbook__page sketchbook__page--left">
              <SketchDrawing still={still} />
            </div>
            <div className="sketchbook__page sketchbook__page--right">
              <MiniSite />
            </div>
            {!still && (
              <span className="sketchbook__cover" aria-hidden="true">
                <img src={art.sketchbookCover} alt="" width={917} height={691} />
              </span>
            )}
          </div>
          <CoffeeSpill />
          <img
            className="prop prop--pencil-coral"
            src={art.pencilCoral}
            alt=""
            width={347}
            height={61}
            style={deep(14)}
          />
          <img
            className="prop prop--pencil-blue"
            src={art.pencilBlue}
            alt=""
            width={347}
            height={62}
            style={deep(10)}
          />
          <img
            className="prop prop--eraser"
            src={art.eraser}
            alt=""
            width={126}
            height={61}
            style={deep(12)}
          />
          <img
            className="prop prop--sharpener"
            src={art.sharpener}
            alt=""
            width={148}
            height={95}
            style={deep(9)}
          />
        </div>
      </div>
    </section>
  );
}
