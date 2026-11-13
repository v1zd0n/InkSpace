import { announce } from '@ssb/a11y';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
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

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Where the card goes: under the control it points at, or above it near the bottom. */
function cardPlace(box: Box | null, viewport: { width: number; height: number }) {
  const width = Math.min(360, viewport.width - 32);
  if (!box)
    return {
      top: Math.max(16, viewport.height / 2 - 160),
      left: (viewport.width - width) / 2,
      width,
    };
  const below = box.top + box.height + 12;
  const top = below + 240 < viewport.height ? below : Math.max(16, box.top - 252);
  const left = Math.min(
    Math.max(16, box.left + box.width / 2 - width / 2),
    viewport.width - width - 16,
  );
  return { top, left, width };
}

/**
 * The welcome in the editor: a card with the snail beside the control each step is about, which
 * a ring marks. A non-modal dialog (the editor stays usable): focus moves to it at each step and
 * the step is said; "Назад", "Напред" and "Пропусни"; Escape closes it and focus goes back to
 * where it was. With less motion nothing moves.
 */
export function EditorTour() {
  const { t } = useTranslation();
  const step = useTour((state) => state.step);
  const { go, end } = useTour.getState();
  const [box, setBox] = useState<Box | null>(null);
  const [viewport, setViewport] = useState({ width: 1024, height: 768 });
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
  const place = cardPlace(box, viewport);

  return (
    <>
      {box && (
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
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="tour-card"
        style={{ top: place.top, left: place.left, width: place.width }}
      >
        <Snail className="tour-card__snail" {...stepSnail[current.id]} />
        <p className="tour-card__count">
          {t('editor.tour.count', { step: step + 1, count: tourSteps.length })}
        </p>
        <h2 ref={titleRef} id={titleId} className="tour-card__title" tabIndex={-1}>
          {t(`editor.tour.steps.${current.id}.title`)}
        </h2>
        <p id={textId} className="tour-card__text">
          {t(`editor.tour.steps.${current.id}.text`)}
        </p>
        <div className="tour-card__actions">
          <button type="button" className="button button--ghost button--small" onClick={close}>
            {t('editor.tour.skip')}
          </button>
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
        </div>
      </div>
    </>
  );
}
