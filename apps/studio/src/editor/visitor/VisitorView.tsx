import { announce } from '@ssb/a11y';
import { findBlock } from '@ssb/schema';
import { speak, stopSpeaking, type VoiceLanguage } from '@ssb/voice';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { blockName } from '../blockLabels';
import { useEditorStore } from '../editorStore';
import { type VisitorMode, visitorModes } from '../preview/bridge';
import { readingOrder } from './readingOrder';
import { useVisitor } from './visitorStore';

/** Under this size (CSS px, either way) a target is hard to hit with a shaking hand (WCAG 2.5.8). */
const minimumTarget = 24;

/** A problem a visitor would meet, with the block it is in (to go there). */
function ProblemList({
  items,
}: {
  items: readonly { key: string; text: string; blockId: string | null }[];
}) {
  const { t } = useTranslation();
  const selectBlock = useEditorStore((state) => state.selectBlock);
  if (items.length === 0) return <p className="visitor__fine">{t('visitor.noProblems')}</p>;
  return (
    <ul className="visitor__problems" aria-label={t('visitor.problems')}>
      {items.map((item) => (
        <li key={item.key}>
          {item.blockId ? (
            <button
              type="button"
              className="visitor__problem"
              onClick={() => item.blockId && selectBlock(item.blockId)}
            >
              {item.text}
            </button>
          ) : (
            <span className="visitor__problem">{item.text}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The page read aloud as a screen reader reads it, with the place outlined and written down. */
function ReaderPlayer() {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const setSpotlight = useVisitor((state) => state.setSpotlight);
  const said = useMemo(
    () => (page ? readingOrder(page, i18n.language, t) : []),
    [page, i18n.language, t],
  );
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = said[Math.min(at, said.length - 1)];
  const language: VoiceLanguage = i18n.language === 'en' ? 'en' : 'bg';

  useEffect(() => {
    setSpotlight(current?.blockId ?? null);
  }, [current, setSpotlight]);

  useEffect(() => {
    if (!playing || !current) return;
    let cancelled = false;
    const next = () => {
      if (cancelled) return;
      if (at + 1 >= said.length) setPlaying(false);
      else setAt(at + 1);
    };
    // Without a voice on this device the reading still moves on, written and outlined.
    const spoken = speak(current.text, { language, onEnd: next });
    const timer = spoken ? 0 : window.setTimeout(next, 2200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [playing, at, current, said.length, language]);

  useEffect(() => () => stopSpeaking(), []);

  const go = (index: number) => {
    stopSpeaking();
    setAt(Math.max(0, Math.min(index, said.length - 1)));
  };
  const problems = said
    .filter((item) => item.problem)
    .map((item) => ({ key: item.blockId, text: item.text, blockId: item.blockId }));

  return (
    <div className="visitor__reader">
      <div className="visitor__controls" role="group" aria-label={t('visitor.reader.controls')}>
        <button type="button" className="button button--small" onClick={() => go(at - 1)}>
          <SkipBack className="icon" aria-hidden="true" />
          {t('visitor.reader.back')}
        </button>
        <button
          type="button"
          className="button button--small button--primary"
          aria-pressed={playing}
          onClick={() => {
            if (playing) stopSpeaking();
            setPlaying(!playing);
          }}
        >
          {playing ? (
            <Pause className="icon" aria-hidden="true" />
          ) : (
            <Play className="icon" aria-hidden="true" />
          )}
          {t(playing ? 'visitor.reader.pause' : 'visitor.reader.play')}
        </button>
        <button type="button" className="button button--small" onClick={() => go(at + 1)}>
          <SkipForward className="icon" aria-hidden="true" />
          {t('visitor.reader.next')}
        </button>
      </div>
      <ol className="visitor__transcript" aria-label={t('visitor.reader.transcript')}>
        {said.map((item, index) => (
          <li key={`${item.blockId}-${index}`}>
            <button
              type="button"
              className="visitor__line"
              aria-current={index === at ? 'true' : undefined}
              data-problem={item.problem}
              onClick={() => go(index)}
            >
              {item.text}
            </button>
          </li>
        ))}
      </ol>
      <ProblemList items={problems} />
    </div>
  );
}

/** The Tab order as a visitor goes through it, and what has no name. */
function KeyboardReport() {
  const { t, i18n } = useTranslation();
  const targets = useVisitor((state) => state.targets);
  const setSpotlight = useVisitor((state) => state.setSpotlight);
  const page = useEditorStore((state) => state.page);
  const [walkingAsked, setWalking] = useState(false);
  const [step, setStep] = useState(0);
  // The walk ends by itself after the last stop.
  const walking = walkingAsked && step < targets.length;

  useEffect(() => {
    const target = targets[step];
    if (!walking || !target) return;
    setSpotlight(target.blockId);
    announce(
      target.name
        ? t('visitor.keyboard.stop', { order: target.order, name: target.name })
        : t('visitor.keyboard.stopNoName', { order: target.order }),
    );
    const timer = window.setTimeout(() => setStep(step + 1), 800);
    return () => window.clearTimeout(timer);
  }, [walking, step, targets, setSpotlight, t]);

  const unnamed = targets
    .filter((target) => !target.name)
    .map((target) => {
      const found = target.blockId && page ? findBlock(page, target.blockId)?.block : undefined;
      const block = found ? blockName(found, i18n.language) : '';
      return {
        key: `noname-${target.order}`,
        text: t('visitor.keyboard.noName', { order: target.order, block }),
        blockId: target.blockId,
      };
    });

  return (
    <div className="visitor__report">
      <p>{t('visitor.keyboard.count', { count: targets.length })}</p>
      <button
        type="button"
        className="button button--small"
        aria-pressed={walking}
        onClick={() => {
          setStep(0);
          setWalking(!walking);
        }}
      >
        {walking ? (
          <Pause className="icon" aria-hidden="true" />
        ) : (
          <Play className="icon" aria-hidden="true" />
        )}
        {t(walking ? 'visitor.keyboard.stopWalk' : 'visitor.keyboard.walk')}
      </button>
      <ProblemList items={unnamed} />
    </div>
  );
}

/** The targets too small for a shaking hand. */
function TremorReport() {
  const { t } = useTranslation();
  const targets = useVisitor((state) => state.targets);
  const small = targets
    .filter((target) => target.width < minimumTarget || target.height < minimumTarget)
    .map((target) => ({
      key: `small-${target.order}`,
      text: t('visitor.tremor.small', {
        name: target.name || t('visitor.tremor.unnamed'),
        width: target.width,
        height: target.height,
      }),
      blockId: target.blockId,
    }));
  return (
    <div className="visitor__report">
      <p>{t('visitor.tremor.count', { count: small.length })}</p>
      <ProblemList items={small} />
    </div>
  );
}

/**
 * "Как го вижда посетител": the preview shows the page as one kind of visitor meets it – through
 * colour blindness or blurred sight, with a shaking hand, with the keyboard alone or with a
 * screen reader – and says what would stand in their way.
 */
export function VisitorView() {
  const { t } = useTranslation();
  const mode = useVisitor((state) => state.mode);
  const setMode = useVisitor((state) => state.setMode);
  const selectId = useId();

  return (
    <div className="visitor" data-mode={mode}>
      <div className="visitor__choose">
        <label htmlFor={selectId} className="visitor__label">
          {t('visitor.label')}
        </label>
        <select
          id={selectId}
          className="field__input visitor__select"
          value={mode}
          onChange={(event) => {
            const next = event.target.value as VisitorMode;
            stopSpeaking();
            setMode(next);
            announce(
              t('visitor.announce', {
                mode: t(`visitor.modes.${next}`),
                about: t(`visitor.about.${next}`),
              }),
            );
          }}
        >
          {visitorModes.map((option) => (
            <option key={option} value={option}>
              {t(`visitor.modes.${option}`)}
            </option>
          ))}
        </select>
      </div>
      {mode !== 'none' && (
        <div className="visitor__panel">
          <p className="visitor__about">{t(`visitor.about.${mode}`)}</p>
          {mode === 'reader' && <ReaderPlayer />}
          {mode === 'keyboard' && <KeyboardReport />}
          {mode === 'tremor' && <TremorReport />}
        </div>
      )}
    </div>
  );
}
