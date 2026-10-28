import { announce } from '@ssb/a11y';
import { History, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import { useEditorStore } from './editorStore';
import { allSteps, pageAtStep, stepAge } from './historySteps';
import { DrawnIcon } from '../art/DrawnIcon';

interface TimeMachineState {
  open: boolean;
  /** The step shown in the preview; null: now. */
  step: number | null;
  setOpen(open: boolean): void;
  setStep(step: number | null): void;
}

/** The time machine's strip and the step it shows, shared by the top bar and the preview. */
export const useTimeMachine = create<TimeMachineState>()((set) => ({
  open: false,
  step: null,
  setOpen: (open) => set({ open, step: null }),
  setStep: (step) => set({ step }),
}));

export const timeMachineId = 'time-machine';

/** The button by undo and redo that opens and closes the time machine. */
export function TimeMachineButton() {
  const { t } = useTranslation();
  const open = useTimeMachine((state) => state.open);
  const setOpen = useTimeMachine((state) => state.setOpen);
  return (
    <button
      type="button"
      className="button button--small"
      aria-pressed={open}
      aria-controls={open ? timeMachineId : undefined}
      onClick={() => {
        setOpen(!open);
        announce(t(open ? 'editor.timeMachine.closed' : 'editor.timeMachine.opened'));
      }}
    >
      <DrawnIcon name="editor-time-machine" icon={History} />
      <span className="button__text">{t('editor.timeMachine.button')}</span>
    </button>
  );
}

/**
 * "Машина на времето": every step of the page's history on one strip. Moving along it shows the
 * page as it was at that step in the preview, with what differs from now outlined – and nothing
 * changes until "Върни тук", which brings that state back as one new step (so Undo takes it back
 * too). "Пусни историята" plays the page from the first step to now.
 */
export function TimeMachine() {
  const { t, i18n } = useTranslation();
  const history = useEditorStore((state) => state.history);
  const step = useTimeMachine((state) => state.step);
  const setStep = useTimeMachine((state) => state.setStep);
  const setOpen = useTimeMachine((state) => state.setOpen);
  const [playing, setPlaying] = useState(false);
  const headingId = useId();
  const stripRef = useRef<HTMLElement>(null);
  // Escape in the strip closes it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !stripRef.current?.contains(event.target as Node)) return;
      event.preventDefault();
      setOpen(false);
      announce(t('editor.timeMachine.closed'));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen, t]);
  const steps = useMemo(() => allSteps(history), [history]);
  const now = history.past.length;
  const shown = step ?? now;
  // The clock for "преди 3 минути", read once per step shown.
  const [clock, setClock] = useState(() => Date.now());

  const describe = (index: number) => {
    if (index === 0) return t('editor.timeMachine.start');
    const entry = steps[index - 1];
    const age = stepAge(entry?.at, clock, i18n.language, t('editor.timeMachine.justNow'));
    return [entry?.label, age].filter(Boolean).join(', ');
  };
  const position = t(
    shown === now ? 'editor.timeMachine.positionNow' : 'editor.timeMachine.position',
    {
      step: shown,
      count: steps.length,
      what: describe(shown),
    },
  );

  // Plays the page from the first step to now, one step at a time.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = shown + 1;
      if (next > steps.length) {
        setPlaying(false);
        return;
      }
      setStep(next === now ? null : next);
      announce(describe(next));
    }, 600);
    return () => window.clearTimeout(timer);
  });

  const go = (index: number) => {
    setClock(Date.now());
    setStep(index === now ? null : index);
  };

  const restore = () => {
    const { page, site, apply, applySite } = useEditorStore.getState();
    if (!page || !site || shown === now) return;
    const back = pageAtStep(page, site.tokens, history, shown);
    const label = t('editor.timeMachine.historyLabel', { what: describe(shown) });
    if (back.pageOps.length) apply(back.pageOps, label);
    if (back.siteOps.length) applySite(back.siteOps, label);
    setStep(null);
    announce(t('editor.timeMachine.restored', { what: describe(shown) }));
  };

  return (
    <section id={timeMachineId} className="time-machine" aria-labelledby={headingId} ref={stripRef}>
      <div className="time-machine__head">
        <h3 id={headingId} className="time-machine__title">
          <DrawnIcon name="editor-time-machine" icon={History} />
          {t('editor.timeMachine.title')}
        </h3>
        <p className="time-machine__position">{position}</p>
      </div>
      {steps.length === 0 ? (
        <p className="time-machine__empty">{t('editor.timeMachine.empty')}</p>
      ) : (
        <>
          <input
            type="range"
            className="time-machine__range"
            min={0}
            max={steps.length}
            step={1}
            value={shown}
            aria-label={t('editor.timeMachine.slider')}
            aria-valuetext={position}
            onChange={(event) => go(Number(event.target.value))}
          />
          {/* The steps as marks along the strip, for the pointer; the slider is the keyboard's way. */}
          <ol className="time-machine__ticks" aria-hidden="true">
            {[0, ...steps.map((_, index) => index + 1)].map((index) => (
              <li key={index}>
                <button
                  type="button"
                  tabIndex={-1}
                  className="time-machine__tick"
                  data-now={index === now}
                  data-shown={index === shown}
                  data-undone={index > now}
                  title={describe(index)}
                  onClick={() => go(index)}
                />
              </li>
            ))}
          </ol>
          <div className="time-machine__actions">
            <button
              type="button"
              className="button button--small"
              aria-pressed={playing}
              onClick={() => {
                if (!playing && shown >= steps.length) go(0);
                setPlaying(!playing);
              }}
            >
              {playing ? (
                <Pause className="icon" aria-hidden="true" />
              ) : (
                <Play className="icon" aria-hidden="true" />
              )}
              {t(playing ? 'editor.timeMachine.pause' : 'editor.timeMachine.play')}
            </button>
            <button
              type="button"
              className="button button--small button--primary"
              disabled={shown === now}
              onClick={restore}
            >
              <RotateCcw className="icon" aria-hidden="true" />
              {t('editor.timeMachine.restore')}
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => {
                setOpen(false);
                announce(t('editor.timeMachine.closed'));
              }}
            >
              <X className="icon" aria-hidden="true" />
              {t('editor.timeMachine.close')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
