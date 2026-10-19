import { announce } from '@ssb/a11y';
import { Download, Pause, Play, Save, UserPlus } from 'lucide-react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { downloadText } from '../utils/csv';
import { newParticipantCode } from './collection';
import {
  elapsed,
  formatDuration,
  newUsabilitySession,
  type Outcome,
  outcomes,
  readUsabilitySessions,
  sessionsCsv,
  susGrade,
  susScore,
  type TaskResult,
  usabilitySummary,
  type UsabilitySession,
  writeUsabilitySessions,
} from './usability';

const today = () => new Date().toISOString().slice(0, 10);
/** The time now; read in event handlers and the ticking clock, never while rendering. */
const clock = () => Date.now();
const susStatements = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const answers = [1, 2, 3, 4, 5] as const;
const sessionFields = ['code', 'assistiveTech', 'device'] as const;

/** One task: its timer, errors, requests for help, the outcome and notes. */
function TaskCard({
  result,
  shownMs,
  running,
  onTimer,
  onChange,
}: {
  result: TaskResult;
  /** The time to show: measured so far, plus the running part. */
  shownMs: number;
  running: boolean;
  onTimer(): void;
  onChange(result: TaskResult): void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const time = formatDuration(shownMs);
  const task = result.task as 1 | 2 | 3 | 4 | 5;

  return (
    <section aria-labelledby={`${id}-title`} className="lab-card lab-task">
      <h3 id={`${id}-title`}>{t(`lab.session.tasks.${task}`)}</h3>
      <div className="lab-actions">
        {/* A timer is not read out every second; its button says whether it runs. */}
        <p role="timer" className="lab-timer" aria-label={t('lab.session.time', { time })}>
          {time}
        </p>
        <button type="button" className="button" aria-pressed={running} onClick={onTimer}>
          {running ? (
            <Pause className="icon" aria-hidden="true" />
          ) : (
            <Play className="icon" aria-hidden="true" />
          )}
          {running ? t('lab.session.stop') : t('lab.session.start')}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            onChange({ ...result, errors: result.errors + 1 });
            announce(t('lab.session.errorsNow', { count: result.errors + 1 }));
          }}
        >
          {t('lab.session.addError', { count: result.errors })}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            onChange({ ...result, help: result.help + 1 });
            announce(t('lab.session.helpNow', { count: result.help + 1 }));
          }}
        >
          {t('lab.session.addHelp', { count: result.help })}
        </button>
      </div>
      <fieldset className="lab-kinds">
        <legend className="field__label">{t('lab.session.outcome')}</legend>
        {outcomes.map((outcome) => (
          <label key={outcome} className="manage-check">
            <input
              type="radio"
              name={`${id}-outcome`}
              checked={result.outcome === outcome}
              onChange={() => onChange({ ...result, outcome: outcome as Outcome })}
            />
            {t(`lab.session.outcomes.${outcome}`)}
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-notes`} className="field__label">
          {t('lab.session.notes')}
        </label>
        <textarea
          id={`${id}-notes`}
          rows={2}
          className="field__input"
          value={result.notes}
          onChange={(event) => onChange({ ...result, notes: event.target.value })}
        />
      </div>
    </section>
  );
}

/** The ten SUS statements, each a group of five answers, and the score once all are answered. */
function SusForm({
  answersGiven,
  onAnswer,
}: {
  answersGiven: (number | null)[];
  onAnswer(index: number, value: number): void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const score = susScore(answersGiven);
  return (
    <section aria-labelledby={`${id}-title`} className="lab-card">
      <h3 id={`${id}-title`}>{t('lab.session.susTitle')}</h3>
      <p>{t('lab.session.susIntro')}</p>
      {susStatements.map((number, index) => (
        <fieldset key={number} className="lab-sus">
          <legend>
            {number}. {t(`lab.session.sus.${number}`)}
          </legend>
          <div className="lab-sus__answers">
            {answers.map((value) => (
              <label key={value} className="manage-check">
                <input
                  type="radio"
                  name={`${id}-${number}`}
                  checked={answersGiven[index] === value}
                  onChange={() => onAnswer(index, value)}
                />
                {t(`lab.session.answers.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="lab-sus__score" aria-live="polite">
        {score === null
          ? t('lab.session.susMissing', {
              count: answersGiven.filter((answer) => answer === null).length,
            })
          : t('lab.session.susScore', {
              score: new Intl.NumberFormat(i18n.language).format(score),
              grade: t(`lab.session.grades.${susGrade(score)}`),
            })}
      </p>
    </section>
  );
}

/**
 * The facilitator's page for user testing: a session per participant with every task timed and
 * counted, the SUS and quotes; saved sessions in a table with the summary of the plan's measures
 * and a CSV for docs/user-testing/results.md. Kept in this browser only.
 */
export function UsabilityPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle(t('lab.session.title'));
  const ids = useId();
  const [sessions, setSessions] = useState<UsabilitySession[]>(() => readUsabilitySessions());
  const [current, setCurrent] = useState<UsabilitySession | null>(null);
  const [timer, setTimer] = useState<{ task: number; since: number } | null>(null);
  const [now, setNow] = useState(clock);

  // The clock only redraws the running timer; the measured time comes from timestamps.
  useEffect(() => {
    if (!timer) return;
    const tick = window.setInterval(() => setNow(clock()), 1000);
    return () => window.clearInterval(tick);
  }, [timer]);

  const update = (change: Partial<UsabilitySession>) =>
    setCurrent((session) => (session ? { ...session, ...change } : session));
  const updateTask = (result: TaskResult) =>
    setCurrent((session) =>
      session
        ? {
            ...session,
            tasks: session.tasks.map((task) => (task.task === result.task ? result : task)),
          }
        : session,
    );

  /** Starts a task's timer, stopping another that runs; stopping adds the time to the task. */
  const toggleTimer = (task: number) => {
    const stamp = clock();
    setNow(stamp);
    setCurrent((session) => {
      if (!session || !timer) return session;
      return {
        ...session,
        tasks: session.tasks.map((result) =>
          result.task === timer.task
            ? { ...result, ms: elapsed(result, timer.since, stamp) }
            : result,
        ),
      };
    });
    const starting = timer?.task !== task;
    setTimer(starting ? { task, since: stamp } : null);
    announce(
      starting ? t('lab.session.timerStarted', { task }) : t('lab.session.timerStopped', { task }),
    );
  };

  const start = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get('code') ?? '').trim() || newParticipantCode();
    setCurrent({
      ...newUsabilitySession(code, today()),
      assistiveTech: String(form.get('assistiveTech') ?? ''),
      device: String(form.get('device') ?? ''),
    });
    announce(t('lab.session.started', { code }));
  };

  const save = () => {
    if (!current) return;
    let session = current;
    if (timer) {
      const stamp = clock();
      session = {
        ...session,
        tasks: session.tasks.map((result) =>
          result.task === timer.task
            ? { ...result, ms: elapsed(result, timer.since, stamp) }
            : result,
        ),
      };
    }
    const next = [...sessions.filter((other) => other.id !== session.id), session];
    setSessions(next);
    writeUsabilitySessions(next);
    setCurrent(null);
    setTimer(null);
    announce(t('lab.session.saved', { code: session.code }));
  };

  const summary = usabilitySummary(sessions);
  const number = (value: number | null, digits = 1) =>
    value === null
      ? '–'
      : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);

  return (
    <div className="lab">
      <div className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">{t('lab.session.eyebrow')}</p>
          <PageHeading>{t('lab.session.title')}</PageHeading>
          <p className="page-header__lead">{t('lab.session.intro')}</p>
        </div>
      </div>

      {!current ? (
        <form className="form lab-card" onSubmit={start}>
          <h2>{t('lab.session.newTitle')}</h2>
          {sessionFields.map((name) => (
            <div key={name} className="field">
              <label htmlFor={`${ids}-${name}`} className="field__label">
                {t(`lab.session.fields.${name}`)}
              </label>
              <input
                id={`${ids}-${name}`}
                name={name}
                className="field__input"
                autoComplete="off"
                defaultValue={name === 'code' ? newParticipantCode() : ''}
              />
            </div>
          ))}
          <div>
            <button type="submit" className="button button--primary">
              <UserPlus className="icon" aria-hidden="true" />
              {t('lab.session.begin')}
            </button>
          </div>
        </form>
      ) : (
        <section aria-labelledby={`${ids}-current`} className="lab">
          <h2 id={`${ids}-current`}>{t('lab.session.currentTitle', { code: current.code })}</h2>
          {current.tasks.map((result) => (
            <TaskCard
              key={result.task}
              result={result}
              running={timer?.task === result.task}
              shownMs={elapsed(result, timer?.task === result.task ? timer.since : null, now)}
              onTimer={() => toggleTimer(result.task)}
              onChange={updateTask}
            />
          ))}
          <SusForm
            answersGiven={current.sus}
            onAnswer={(index, value) =>
              update({
                sus: current.sus.map((answer, other) => (other === index ? value : answer)),
              })
            }
          />
          <div className="field lab-card">
            <label htmlFor={`${ids}-quotes`} className="field__label">
              {t('lab.session.quotes')}
            </label>
            <textarea
              id={`${ids}-quotes`}
              rows={4}
              className="field__input"
              value={current.quotes}
              onChange={(event) => update({ quotes: event.target.value })}
            />
          </div>
          <div className="lab-actions">
            <button type="button" className="button button--primary" onClick={save}>
              <Save className="icon" aria-hidden="true" />
              {t('lab.session.save')}
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby={`${ids}-saved`} className="lab-card">
        <h2 id={`${ids}-saved`}>{t('lab.session.savedTitle', { count: sessions.length })}</h2>
        {sessions.length > 0 && (
          <div className="manage-table-wrap">
            <table className="manage-table">
              <caption className="visually-hidden">{t('lab.session.tableCaption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('lab.session.columns.code')}</th>
                  <th scope="col">{t('lab.session.columns.firstSite')}</th>
                  <th scope="col">{t('lab.session.columns.errors')}</th>
                  <th scope="col">{t('lab.session.columns.help')}</th>
                  <th scope="col">{t('lab.session.columns.sus')}</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <th scope="row">{session.code}</th>
                    <td>{formatDuration(session.tasks[0]!.ms)}</td>
                    <td>{session.tasks.reduce((sum, task) => sum + task.errors, 0)}</td>
                    <td>{session.tasks.reduce((sum, task) => sum + task.help, 0)}</td>
                    <td>{number(susScore(session.sus))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p>
          {t('lab.session.summary', {
            participants: summary.participants,
            firstSite:
              summary.medianFirstSite === null ? '–' : formatDuration(summary.medianFirstSite),
            errors: number(summary.meanErrors),
            help: number(summary.meanHelp),
            sus: number(summary.meanSus),
          })}
        </p>
        <div>
          <button
            type="button"
            className="button"
            disabled={sessions.length === 0}
            onClick={() =>
              downloadText(
                `user-testing-${today()}.csv`,
                sessionsCsv(sessions),
                'text/csv;charset=utf-8',
              )
            }
          >
            <Download className="icon" aria-hidden="true" />
            {t('lab.session.download')}
          </button>
        </div>
      </section>
    </div>
  );
}
