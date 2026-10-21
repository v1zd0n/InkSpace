import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import {
  Birds,
  Butterfly,
  Cloud,
  DrawingDefs,
  Ground,
  House,
  Kite,
  PaperFrame,
  Sparkle,
  Sun,
  Swirl,
  Tree,
} from './ChildDrawings';
import { layoutWord } from './pencilLetters';

const at = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

/** When each letter of the title starts being drawn, and how long one letter takes. */
export const letterStart = 0.35;
export const letterStep = 0.3;

/**
 * A crayon colouring a band in fast, the way the drawings are coloured: up and down, left to
 * right, every stroke up leaning forward as a hand's does.
 */
export function scribble(width: number, top: number, bottom: number, step = 6.5): string {
  const lean = step * 0.6;
  const points: string[] = [];
  for (let x = -4, down = true; x <= width + 4; x += step, down = !down) {
    points.push(down ? `${x.toFixed(1)} ${bottom}` : `${(x + lean).toFixed(1)} ${top}`);
  }
  return `M${points.join(' L')}`;
}

const tilts = [-3, 2.5, -1.5, 3, -2.5, 1.5, -2, 2];
const lifts = [2, -3, 1.5, -1.5, 3, -2.5, 1, -2];

/** How the n-th letter of a child's writing leans and how far it jumps off the line. */
export function wobble(index: number): { tilt: number; lift: number } {
  return { tilt: tilts[index % tilts.length]!, lift: lifts[index % lifts.length]! };
}

/**
 * The title, written with a pencil: every letter is drawn stroke by stroke (pencilLetters.ts),
 * leaning and jumping a little as a child's letters do, with a lighter second line beside it as
 * pencils leave, then coloured over with a yellow crayon.
 */
export function DrawnTitle({ word }: { word: string }) {
  const { letters, width } = layoutWord(word);
  const pad = 14;
  const done = letterStart + letters.length * letterStep + 0.3;
  return (
    <svg
      className="drawn-title"
      viewBox={`${-pad} ${-pad} ${width + pad * 2} ${100 + pad * 2}`}
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="crayon-stroke"
        d={scribble(width, 58, 92)}
        pathLength={1}
        filter="url(#crayon)"
        style={at(done)}
      />
      <g filter="url(#pencil)">
        {letters.map((letter, index) => {
          const { tilt, lift } = wobble(index);
          return (
            <g
              key={`${letter.char}-${letter.x}`}
              transform={`translate(${letter.x} ${lift}) rotate(${tilt} ${letter.width / 2} 50)`}
            >
              <path
                className="pencil pencil--shade"
                d={letter.d}
                pathLength={1}
                transform="translate(2.5 1.8)"
                style={at(letterStart + index * letterStep + 0.15)}
              />
              <path
                className="pencil"
                d={letter.d}
                pathLength={1}
                style={at(letterStart + index * letterStep)}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/**
 * The top of the start page as one child's drawing on a sheet of paper: the title written in
 * pencil in the middle, the motto under it, the way in, and around them a sun, clouds, a kite,
 * birds, a butterfly, a house and a tree on the grass – each drawn as you watch. With less motion
 * (or "Спри анимациите") the drawing is simply there.
 */
export function HeroDrawing({
  titleId,
  actions,
  tools,
}: {
  titleId: string;
  actions: ReactNode;
  tools: ReactNode;
}) {
  const { t } = useTranslation();
  const title = t('landing.hero.title');
  return (
    <section className="hero-drawing" aria-labelledby={titleId}>
      <DrawingDefs />
      <PaperFrame />

      <div className="hero-drawing__sky" aria-hidden="true">
        <div className="hero-item hero-item--kite">
          <Kite />
        </div>
        <div className="hero-item hero-item--cloud-one">
          <Cloud delay={0.5} />
        </div>
        <div className="hero-item hero-item--cloud-two">
          <Cloud delay={1.1} />
        </div>
        <div className="hero-item hero-item--birds">
          <Birds />
        </div>
        <div className="hero-item hero-item--sun">
          <Sun />
        </div>
        <div className="hero-item hero-item--butterfly">
          <Butterfly />
        </div>
        <div className="hero-item hero-item--star-one">
          <Sparkle color="yellow" delay={3.2} />
        </div>
        <div className="hero-item hero-item--star-two">
          <Sparkle color="pink" delay={3.5} />
        </div>
        <div className="hero-item hero-item--star-three">
          <Sparkle color="blue" delay={3.8} />
        </div>
        <div className="hero-item hero-item--swirl-one">
          <Swirl color="purple" delay={3.3} />
        </div>
        <div className="hero-item hero-item--swirl-two">
          <Swirl color="orange" delay={3.6} />
        </div>
      </div>

      <div className="hero-drawing__content">
        <div id={titleId}>
          <PageHeading className="hero-drawing__title">
            <span className="visually-hidden" lang="en">
              {title}
            </span>
            <DrawnTitle word={title} />
          </PageHeading>
        </div>
        <p className="hero-drawing__motto">
          <span className="hero-drawing__motto-text">{t('landing.hero.motto')}</span>
          <svg
            className="hero-drawing__underline"
            viewBox="0 0 300 20"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              className="ink"
              d="M4 12 C70 4 150 16 222 8 C250 5 276 9 296 6"
              pathLength={1}
              style={at(letterStart + title.length * letterStep + 1.1)}
            />
          </svg>
        </p>
        {actions}
        {tools}
      </div>

      <div className="hero-drawing__land" aria-hidden="true">
        <div className="hero-item hero-item--house">
          <House />
        </div>
        <div className="hero-item hero-item--tree">
          <Tree />
        </div>
        <div className="hero-drawing__ground">
          {[0, 1, 2, 3, 4].map((part) => (
            <Ground key={part} part={part} />
          ))}
        </div>
      </div>
    </section>
  );
}
