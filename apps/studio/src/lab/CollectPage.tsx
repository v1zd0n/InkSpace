import { announce } from '@ssb/a11y';
import { commit, emptySketch, type Sketch, sketchSummary, startHistory } from '@ssb/sketch';
import { ArrowRight, Download, RotateCcw, SkipForward, UserPlus } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { padStrokes } from '../sketch/TemplateRecorderPage';
import { SketchBoard } from '../sketch/SketchBoard';
import { downloadJson } from '../utils/download';
import {
  type CollectedDrawing,
  collectedSessions,
  collectTasks,
  newParticipantCode,
  type Participant,
  sessionFile,
} from './collection';

/** A small sheet for one shape, a whole page for the page tasks. */
const padFor = (kind: 'shape' | 'page'): Sketch =>
  kind === 'shape' ? { width: 600, height: 400, strokes: [], shapes: [] } : emptySketch();

const today = () => new Date().toISOString().slice(0, 10);

/** The consent and the participant's anonymous code; nothing starts without the consent. */
function ConsentForm({ onStart }: { onStart(participant: Participant): void }) {
  const { t } = useTranslation();
  const id = useId();
  const [code, setCode] = useState(() => newParticipantCode());
  const [tremor, setTremor] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [missing, setMissing] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!agreed) {
      setMissing(true);
      document.getElementById(`${id}-consent`)?.focus();
      return;
    }
    onStart({ code: code.trim() || newParticipantCode(), tremor });
  };

  return (
    <form className="form lab-card" onSubmit={submit} noValidate>
      <h2>{t('lab.collect.consentTitle')}</h2>
      <p>{t('lab.collect.consentText')}</p>
      <ul className="lab-list">
        <li>{t('lab.collect.consentPoints.anonymous')}</li>
        <li>{t('lab.collect.consentPoints.local')}</li>
        <li>{t('lab.collect.consentPoints.skip')}</li>
        <li>{t('lab.collect.consentPoints.stop')}</li>
      </ul>
      <div className="field">
        <label htmlFor={`${id}-code`} className="field__label">
          {t('lab.collect.code')}
        </label>
        <p id={`${id}-code-hint`} className="field__hint">
          {t('lab.collect.codeHint')}
        </p>
        <input
          id={`${id}-code`}
          className="field__input"
          value={code}
          autoComplete="off"
          aria-describedby={`${id}-code-hint`}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>
      <label className="manage-check">
        <input
          type="checkbox"
          checked={tremor}
          onChange={(event) => setTremor(event.target.checked)}
        />
        {t('lab.collect.tremor')}
      </label>
      <div className="field">
        <label className="manage-check">
          <input
            id={`${id}-consent`}
            type="checkbox"
            checked={agreed}
            aria-invalid={missing && !agreed ? true : undefined}
            aria-describedby={missing && !agreed ? `${id}-consent-error` : undefined}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          {t('lab.collect.consent')}
        </label>
        {missing && !agreed && (
          <p id={`${id}-consent-error`} className="field__error">
            {t('lab.collect.consentMissing')}
          </p>
        )}
      </div>
      <div>
        <button type="submit" className="button button--primary">
          <ArrowRight className="icon" aria-hidden="true" />
          {t('lab.collect.start')}
        </button>
      </div>
    </form>
  );
}

/**
 * Collecting drawings for the test set (A21): after the consent, the person draws each shape
 * twice and two pages from a description; each drawing can be skipped. The session is kept in
 * this browser and can be downloaded as a test set file for /lab/label.
 */
export function CollectPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('lab.collect.title'));
  const ids = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [drawings, setDrawings] = useState<CollectedDrawing[]>([]);
  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState(() => startHistory(padFor('shape')));
  const [empty, setEmpty] = useState(false);
  const task = collectTasks[index];
  const finished = participant !== null && !task;

  // Each new task (and the end) puts focus on its heading, so screen readers read it first.
  useEffect(() => {
    if (participant) headingRef.current?.focus();
  }, [participant, index]);

  // The finished session stays in this browser until it is downloaded and labelled.
  useEffect(() => {
    if (finished && drawings.length) {
      void collectedSessions.add(sessionFile(participant, drawings, today()));
    }
  }, [finished, participant, drawings]);

  const next = (drawing?: CollectedDrawing) => {
    const nextTask = collectTasks[index + 1];
    if (drawing) setDrawings((current) => [...current, drawing]);
    setEmpty(false);
    setIndex(index + 1);
    setHistory(startHistory(padFor(nextTask?.kind ?? 'shape')));
  };

  const save = () => {
    const pad = history.present;
    if (!task || pad.strokes.length === 0) {
      setEmpty(true);
      announce(t('lab.collect.emptyDrawing'));
      return;
    }
    const device = pad.strokes.at(-1)?.pointer ?? 'mouse';
    const recordedAt = new Date().toISOString();
    next(
      task.kind === 'shape'
        ? {
            task: task.id,
            kind: 'shape',
            shape: task.shape,
            device,
            strokes: padStrokes(pad),
            recordedAt,
          }
        : { task: task.id, kind: 'page', device, sketch: pad, expected: task.expected, recordedAt },
    );
    announce(t('lab.collect.saved'));
  };

  const restart = () => {
    setParticipant(null);
    setDrawings([]);
    setIndex(0);
    setHistory(startHistory(padFor('shape')));
  };

  return (
    <div className="lab">
      <div className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">{t('lab.eyebrow')}</p>
          <PageHeading>{t('lab.collect.title')}</PageHeading>
          <p className="page-header__lead">{t('lab.collect.intro')}</p>
        </div>
      </div>

      {!participant && <ConsentForm onStart={setParticipant} />}

      {participant && task && (
        <section aria-labelledby={`${ids}-task`} className="lab-card">
          <h2 id={`${ids}-task`} ref={headingRef} tabIndex={-1}>
            {t('lab.collect.taskTitle', { number: index + 1, count: collectTasks.length })}
          </h2>
          <progress
            className="wizard__progress-bar"
            max={collectTasks.length}
            value={index}
            aria-label={t('lab.collect.progress', { done: index, count: collectTasks.length })}
          />
          <p className="lab-prompt" id={`${ids}-prompt`}>
            {task.kind === 'shape'
              ? t(`lab.collect.shapes.${task.shape}`)
              : t(`lab.collect.pages.${task.page}`)}
          </p>
          <div className={`lab-pad lab-pad--${task.kind}`}>
            <SketchBoard
              sketch={history.present}
              summary={sketchSummary(history.present)}
              tool="pen"
              tremor={participant.tremor}
              zoom={1}
              descriptionId={`${ids}-prompt`}
              keysHelpId={`${ids}-prompt`}
              onChange={(sketch, group) => {
                setEmpty(false);
                setHistory((current) => commit(current, sketch, group));
              }}
              onShapeKey={() => undefined}
              shapeRef={() => undefined}
            />
          </div>
          {empty && (
            <p role="alert" className="field__error">
              {t('lab.collect.emptyDrawing')}
            </p>
          )}
          <div className="lab-actions">
            <button type="button" className="button button--primary" onClick={save}>
              <ArrowRight className="icon" aria-hidden="true" />
              {t('lab.collect.save')}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setHistory(startHistory(padFor(task.kind)))}
            >
              <RotateCcw className="icon" aria-hidden="true" />
              {t('lab.collect.clear')}
            </button>
            <button type="button" className="button button--ghost" onClick={() => next()}>
              <SkipForward className="icon" aria-hidden="true" />
              {t('lab.collect.skip')}
            </button>
          </div>
        </section>
      )}

      {finished && (
        <section aria-labelledby={`${ids}-done`} className="lab-card">
          <h2 id={`${ids}-done`} ref={headingRef} tabIndex={-1}>
            {t('lab.collect.thanks')}
          </h2>
          <p>{t('lab.collect.summary', { count: drawings.length, code: participant.code })}</p>
          <div className="lab-actions">
            <button
              type="button"
              className="button button--primary"
              onClick={() =>
                downloadJson(
                  `ssb-drawings-${today()}-${participant.code}.json`,
                  sessionFile(participant, drawings, today()),
                )
              }
            >
              <Download className="icon" aria-hidden="true" />
              {t('lab.collect.download')}
            </button>
            <button type="button" className="button" onClick={restart}>
              <UserPlus className="icon" aria-hidden="true" />
              {t('lab.collect.nextPerson')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
