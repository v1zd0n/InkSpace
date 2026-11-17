import { announce } from '@ssb/a11y';
import {
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Snail } from '../../art/snail/Snail';
import type { SnailFeeling, SnailMoveName } from '../../art/snail/snailMoves';
import { type TourStep, tourSteps, tourTarget, useTour } from './tourSteps';

/** How the snail is at each step: waving hello, pointing at the control, proud at the end. */
const stepSnail: Record<
  TourStep['id'],
  { play: readonly SnailMoveName[] } | { feeling: SnailFeeling }
> = {
  welcome: { play: ['wave'] },
  sketch: { feeling: 'pointUp' },
  blocks: { feeling: 'pointUp' },
  pages: { feeling: 'pointUp' },
  assistant: { feeling: 'pointDown' },
  publish: { feeling: 'proud' },
};

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Which side of its control the card is on; `centre` is the welcome, in the middle. */
export type CardSide = 'below' | 'above' | 'left' | 'right' | 'centre';

export interface CardPlace {
  top: number;
  left: number;
  width: number;
  side: CardSide;
  /** Where the card's pointer is along its edge that faces the control, in px. */
  arrow: number;
}

/** Room between the card and its control, and between the card and the window's edges. */
const GAP = 18;
const MARGIN = 16;
/** The pointer keeps clear of the card's rounded corners. */
const ARROW_INSET = 28;

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high));

/**
 * Where the card goes, so that it never covers the control it talks about: under a control in
 * the bar at the top, beside one at the side of the window (the dock, the snail), otherwise
 * under or over it – the first side with room for the card. Its pointer aims at the control's
 * middle. Without a control (the welcome) the card is in the middle of the window.
 */
export function placeCard(
  box: Box | null,
  viewport: { width: number; height: number },
  height: number,
): CardPlace {
  const width = Math.min(box ? 380 : 440, viewport.width - 2 * MARGIN);
  const clampLeft = (left: number) => clamp(left, MARGIN, viewport.width - width - MARGIN);
  const clampTop = (top: number) => clamp(top, MARGIN, viewport.height - height - MARGIN);
  if (!box) {
    return {
      top: clampTop((viewport.height - height) / 2),
      left: clampLeft((viewport.width - width) / 2),
      width,
      side: 'centre',
      arrow: 0,
    };
  }

  const right = box.left + box.width;
  const bottom = box.top + box.height;
  const middleX = box.left + box.width / 2;
  const middleY = box.top + box.height / 2;
  const fits: Record<Exclude<CardSide, 'centre'>, boolean> = {
    below: viewport.height - bottom - GAP - MARGIN >= height,
    above: box.top - GAP - MARGIN >= height,
    left: box.left - GAP - MARGIN >= width,
    right: viewport.width - right - GAP - MARGIN >= width,
  };
  const order: Exclude<CardSide, 'centre'>[] =
    middleY < viewport.height * 0.15
      ? ['below', 'left', 'right', 'above']
      : middleX > viewport.width * 0.6
        ? ['left', 'above', 'below', 'right']
        : middleX < viewport.width * 0.25
          ? ['right', 'below', 'above', 'left']
          : ['below', 'above', 'left', 'right'];
  const side = order.find((candidate) => fits[candidate]) ?? 'below';

  if (side === 'left' || side === 'right') {
    const top = clampTop(middleY - height / 2);
    return {
      top,
      left: side === 'left' ? box.left - GAP - width : right + GAP,
      width,
      side,
      arrow: clamp(middleY - top, ARROW_INSET, height - ARROW_INSET),
    };
  }
  const left = clampLeft(middleX - width / 2);
  return {
    top: side === 'below' ? clampTop(bottom + GAP) : clampTop(box.top - GAP - height),
    left,
    width,
    side,
    arrow: clamp(middleX - left, ARROW_INSET, width - ARROW_INSET),
  };
}

/**
 * The welcome in the editor: the snail in a speech bubble that points at the control each step
 * is about, which a ring marks. A non-modal dialog (the editor stays usable): focus moves to it
 * at each step and the step is said; "Назад", "Напред" and "Пропусни"; Escape closes it and focus
 * goes back to where it was. With less motion nothing moves.
 */
export function EditorTour() {
  const { t } = useTranslation();
  const step = useTour((state) => state.step);
  const { go, end } = useTour.getState();
  const [box, setBox] = useState<Box | null>(null);
  const [viewport, setViewport] = useState({ width: 1024, height: 768 });
  const [cardHeight, setCardHeight] = useState(240);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const returnRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const textId = useId();
  const current = step === null ? null : tourSteps[step]!;

  // Where the control of the step is, kept up to date while the window changes.
  useLayoutEffect(() => {
    if (!current) return;
    const measure = () => {
      const target = tourTarget(current);
      const rect = target?.getBoundingClientRect();
      setBox(
        rect && rect.width > 0
          ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
          : null,
      );
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [current]);

  // The card's own height (it changes with the words and the width) decides which side has
  // room for it.
  useLayoutEffect(() => {
    const height = cardRef.current?.offsetHeight ?? 0;
    if (height > 0 && Math.abs(height - cardHeight) > 1) setCardHeight(height);
  }, [current, viewport.width, cardHeight]);

  // Each step takes focus and is said; the first remembers where focus was.
  useEffect(() => {
    if (!current) return;
    if (step === 0 && !returnRef.current) {
      returnRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    titleRef.current?.focus();
    announce(
      t('editor.tour.said', {
        step: (step ?? 0) + 1,
        count: tourSteps.length,
        title: t(`editor.tour.steps.${current.id}.title`),
        text: t(`editor.tour.steps.${current.id}.text`),
      }),
    );
  }, [current, step, t]);

  const close = () => {
    end();
    const back = returnRef.current;
    returnRef.current = null;
    if (back?.isConnected) back.focus();
  };

  // Escape closes the welcome (unless a modal dialog is open over it).
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    if (step === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      onEscape();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  if (!current || step === null) return null;
  const last = step === tourSteps.length - 1;
  const place = placeCard(box, viewport, cardHeight);

  return (
    <>
      {box ? (
        <div
          className="tour-ring"
          aria-hidden="true"
          style={{
            top: box.top - 6,
            left: box.left - 6,
            width: box.width + 12,
            height: box.height + 12,
          }}
        />
      ) : (
        <div className="tour-veil" aria-hidden="true" />
      )}
      <div
        // A new step comes in afresh (and plays its small entrance).
        key={current.id}
        ref={cardRef}
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="tour-card"
        data-side={place.side}
        style={
          {
            top: place.top,
            left: place.left,
            width: place.width,
            '--tour-arrow': `${place.arrow}px`,
          } as CSSProperties
        }
      >
        {place.side !== 'centre' && <span className="tour-card__arrow" aria-hidden="true" />}
        <span className="tour-card__spot" aria-hidden="true">
          <Snail className="tour-card__snail" {...stepSnail[current.id]} />
        </span>
        <div className="tour-card__body">
          <div className="tour-card__progress">
            <p className="tour-card__count">
              {t('editor.tour.count', { step: step + 1, count: tourSteps.length })}
            </p>
            <span className="tour-card__dots" aria-hidden="true">
              {tourSteps.map((item, index) => (
                <span
                  key={item.id}
                  className="tour-card__dot"
                  data-state={index < step ? 'done' : index === step ? 'current' : 'next'}
                />
              ))}
            </span>
          </div>
          <h2 ref={titleRef} id={titleId} className="tour-card__title" tabIndex={-1}>
            {t(`editor.tour.steps.${current.id}.title`)}
          </h2>
          <p id={textId} className="tour-card__text">
            {t(`editor.tour.steps.${current.id}.text`)}
          </p>
          <div className="tour-card__actions">
            <button
              type="button"
              className="button button--ghost button--small tour-card__skip"
              onClick={close}
            >
              {t('editor.tour.skip')}
            </button>
            <span className="tour-card__moves">
              {step > 0 && (
                <button type="button" className="button button--small" onClick={() => go(step - 1)}>
                  {t('editor.tour.back')}
                </button>
              )}
              <button
                type="button"
                className="button button--primary button--small"
                onClick={() => (last ? close() : go(step + 1))}
              >
                {t(last ? 'editor.tour.done' : 'editor.tour.next')}
              </button>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
