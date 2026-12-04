import { announce } from '@ssb/a11y';
import { registry, renderDocument, siteFontIds } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import { CircleCheck, CircleSlash, Film, RotateCcw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import { lessMotion } from '../../art/snail/motion';
import { loadIntoEditor } from '../editorLoader';
import { useEditorStore } from '../editorStore';
import { previewFontCss } from '../preview/previewFonts';
import { autosaver } from '../save/autosave';
import { useVoiceStore } from '../voice/voiceStore';
import { questionForSpeech, readAssistantReply } from './assistantSpeech';
import { useAssistantStore } from './assistantStore';
import { replaySite, showSiteBuilt } from './BuildShow';
import { paintSite, repaint, useSiteArt } from './siteArt';
import { landedProposal } from './siteLand';
import { proposalTokens, reviewSiteLayout, type SiteLayoutReview } from './siteLayout';
import { applyStyle } from './siteStyle';
import { answersAsText, type SiteProposal, type SiteQuestions } from './siteParts';
import { type AppliedSite, applySiteProposal, restoreSite } from './siteProposal';

/** What happened to each site proposal, by its id: kept while the editor is open. */
interface SiteRun {
  state: 'applying' | 'applied' | 'restoring' | 'restored' | 'failed';
  step?: number;
  total?: number;
  applied?: AppliedSite;
  illustrated?: boolean;
}
export const useSiteRuns = create<{
  runs: Readonly<Record<string, SiteRun>>;
  set(id: string, run: SiteRun): void;
}>()((set) => ({
  runs: {},
  set: (id, run) => set((state) => ({ runs: { ...state.runs, [id]: run } })),
}));

/** Show one question at a time and send the completed answers as one message. */
export function SiteQuestionsCard({
  questions,
  active,
  onAnswer,
}: {
  questions: SiteQuestions['questions'];
  active: boolean;
  onAnswer(text: string): void;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const questionRef = useRef<HTMLLegendElement>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [sent, setSent] = useState(false);
  const question = questions[index]!;
  const draft = drafts[question.id] ?? '';
  const decide = t('editor.assistant.site.decide');
  const next = questions.findIndex(({ id }) => !answers[id]);
  const final = index === questions.length - 1;

  useLayoutEffect(() => {
    if (active && !sent) questionRef.current?.focus();
  }, [active, index, sent]);

  const choose = useCallback(
    (answer: string) => {
      const updated = { ...answers, [question.id]: answer };
      setAnswers(updated);
      if (!final) {
        setIndex(index + 1);
        const voice = useVoiceStore.getState();
        if (voice.handsFree && voice.speakBack)
          readAssistantReply(questionForSpeech(questions[index + 1]!), i18n.language);
      } else {
        setSent(true);
        onAnswer(answersAsText(questions, updated, decide));
      }
    },
    [answers, question.id, final, index, questions, i18n.language, onAnswer, decide],
  );

  useEffect(() => {
    if (!active || sent) return;
    const answerQuestionByVoice = (words: string) => {
      const match =
        /^(?:(?:отговор|опция|вариант|точка|option|number)\s+)?([1-5]|едно|две|три|четири|пет|one|two|three|four|five)[.!?]?$/iu.exec(
          words,
        );
      const number = match?.[1]?.toLowerCase();
      const named = [
        ['едно', 'one'],
        ['две', 'two'],
        ['три', 'three'],
        ['четири', 'four'],
        ['пет', 'five'],
      ].findIndex((pair) => number && pair.includes(number));
      const option = named >= 0 ? named : Number(number) - 1;
      choose(question.options[option] ?? words);
    };
    useAssistantStore.setState({ answerQuestionByVoice });
    return () => {
      if (useAssistantStore.getState().answerQuestionByVoice === answerQuestionByVoice)
        useAssistantStore.setState({ answerQuestionByVoice: null });
    };
  }, [active, sent, choose, question.options]);

  return (
    <section aria-labelledby={titleId} className="assistant-proposal site-questions">
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.site.questionsTitle')}
      </h3>
      {active && !sent ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) choose(draft.trim());
          }}
        >
          <ol className="site-questions__steps">
            {questions.map(({ id }, step) => (
              <li key={id}>
                <button
                  type="button"
                  className="site-questions__step"
                  aria-current={index === step ? 'step' : undefined}
                  aria-label={t('editor.assistant.site.questionStep', {
                    step: step + 1,
                    total: questions.length,
                  })}
                  data-answered={Boolean(answers[id])}
                  disabled={next !== -1 && step > next}
                  onClick={() => setIndex(step)}
                >
                  {step + 1}
                </button>
              </li>
            ))}
          </ol>
          <fieldset key={question.id} className="site-questions__question">
            <legend ref={questionRef} tabIndex={-1} className="site-questions__text">
              {question.text}
            </legend>
            <ol className="site-questions__options">
              {question.options.map((option, at) => (
                <li key={option}>
                  <button
                    type="button"
                    className="site-questions__option"
                    aria-pressed={answers[question.id] === option}
                    onClick={() => choose(option)}
                  >
                    <span aria-hidden="true">{at + 1}</span> {option}
                  </button>
                </li>
              ))}
            </ol>
            <label className="site-questions__own">
              <span className="visually-hidden">
                {t('editor.assistant.site.ownAnswer', { question: question.text })}
              </span>
              <input
                type="text"
                className="field__input"
                placeholder={t('editor.assistant.site.ownPlaceholder')}
                value={draft}
                onChange={(event) =>
                  setDrafts((current) => ({ ...current, [question.id]: event.target.value }))
                }
              />
            </label>
          </fieldset>
          <div className="assistant-proposal__actions">
            {draft.trim() && (
              <button type="submit" className="button button--primary button--small">
                {t(
                  final
                    ? 'editor.assistant.site.sendAnswers'
                    : 'editor.assistant.site.nextQuestion',
                )}
              </button>
            )}
            {!question.options.includes(decide) && (
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => choose(decide)}
              >
                {decide}
              </button>
            )}
          </div>
        </form>
      ) : (
        <p className="assistant-proposal__state">{t('editor.assistant.site.questionsClosed')}</p>
      )}
    </section>
  );
}

/** The pictures of the site, each with where it is, and a way to paint one again. */
function PictureGallery({ illustrated = false }: { illustrated?: boolean }) {
  const { t } = useTranslation();
  const pictures = useSiteArt((state) => state.pictures);
  if (!pictures.length) return null;
  return (
    <ul className="site-pictures" aria-label={t('editor.assistant.site.gallery')}>
      {pictures.map((picture, index) => {
        const name = t(`editor.assistant.site.picture.${picture.slot.slot}`);
        const waiting = picture.waiting;
        const keptScene =
          illustrated && picture.slot.slot === 'scene' && picture.state === 'failed';
        const status = keptScene
          ? t('editor.assistant.site.keptScene')
          : picture.state === 'waiting'
            ? waiting
              ? t(`editor.assistant.site.pictureState.${waiting.phase}`)
              : t('editor.assistant.site.pictureState.starting')
            : picture.state === 'failed'
              ? picture.reason
                ? t(`editor.assistant.site.pictureState.${picture.reason}`)
                : t('editor.assistant.site.pictureState.stopped')
              : t(`editor.assistant.site.pictureState.${picture.state}`);
        return (
          <li key={`${picture.slot.slot}-${picture.slot.blockId}`} className="site-pictures__item">
            {picture.url && (
              <span className="site-pictures__frame" aria-hidden="true">
                <img src={picture.url} alt="" />
              </span>
            )}
            <span>
              <strong>{name}</strong>
              <span className="site-pictures__state">{status}</span>
            </span>
            {waiting && picture.state === 'waiting' && (
              <JobTiming seconds={waiting.seconds} position={waiting.position} />
            )}
            {(picture.state === 'failed' || picture.state === 'done') && (
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => void repaint(index)}
              >
                <RotateCcw className="icon" aria-hidden="true" />
                {t('editor.assistant.site.paintAgain')}
                <span className="visually-hidden">: {name}</span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The site in another direction's colours and letters, with one press. */
function StyleChoices({ proposal, projectId }: { proposal: SiteProposal; projectId: string }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(proposal.direction.id);
  if (!proposal.styles?.length) return null;
  const choices = [{ ...proposal.direction, tokens: proposal.tokens }, ...proposal.styles];
  return (
    <fieldset className="site-styles">
      <legend>{t('editor.assistant.site.styles')}</legend>
      <div className="site-styles__choices">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className="site-styles__choice"
            aria-pressed={chosen === choice.id}
            onClick={() => {
              if (chosen === choice.id) return;
              setChosen(choice.id);
              announce(t('editor.assistant.site.styled', { name: choice.name }));
              void applyStyle(
                projectId,
                proposal,
                choice.tokens,
                t('editor.assistant.site.styleStep', { name: choice.name }),
              );
            }}
          >
            <span className="site-styles__swatches" aria-hidden="true">
              {Object.entries(choice.tokens.colors ?? {}).map(([role, colour]) => (
                <span key={role} style={{ backgroundColor: colour }} />
              ))}
            </span>
            {choice.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Estimates come from the image worker and may be absent between stages. */
function JobTiming({
  seconds,
  position,
}: {
  seconds?: number | undefined;
  position?: number | undefined;
}) {
  const { t } = useTranslation();
  return (
    <dl className="site-job-timing">
      <div>
        <dt>{t('editor.assistant.site.timeRemaining')}</dt>
        <dd>
          {seconds === undefined
            ? t('editor.assistant.site.estimateUnknown')
            : seconds < 60
              ? t('editor.assistant.site.secondsEstimate', { count: Math.ceil(seconds) })
              : t('editor.assistant.site.minutesEstimate', { count: Math.ceil(seconds / 60) })}
        </dd>
      </div>
      <div>
        <dt>{t('editor.assistant.site.queuePosition')}</dt>
        <dd>{position && position > 0 ? position : '—'}</dd>
      </div>
    </dl>
  );
}

function PaintingProgress() {
  const { t } = useTranslation();
  const controller = useSiteArt((state) => state.controller);
  if (!controller) return null;
  return (
    <button
      type="button"
      className="button button--ghost button--small"
      onClick={() => useSiteArt.getState().stop()}
    >
      {t('editor.assistant.site.stopPainting')}
    </button>
  );
}

/**
 * A ready-made site's pictures being painted again for it (from "Нов сайт"): what the snail is
 * doing and, at the end, how it went. The template's pictures stay until each new one is in.
 */
export function TemplatePaintingCard() {
  const { t } = useTranslation();
  const titleId = useId();
  const running = useSiteArt((state) => state.controller !== null);
  const painted = useSiteArt((state) => state.painted);
  const total = useSiteArt((state) => state.total);
  const stopped = useSiteArt((state) => state.stopped);
  const result = stopped ? 'stopped' : painted === total ? 'done' : painted > 0 ? 'partly' : 'none';
  return (
    <section aria-labelledby={titleId} className="assistant-proposal site-proposal">
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.site.template.title')}
      </h3>
      {running ? (
        <>
          <p className="site-proposal__idea">{t('editor.assistant.site.template.intro')}</p>
          <div className="assistant-proposal__actions site-proposal__made">
            <PictureGallery />
            <PaintingProgress />
          </div>
        </>
      ) : (
        <p className="assistant-proposal__state">
          {t(`editor.assistant.site.template.${result}`, { painted, total })}
        </p>
      )}
    </section>
  );
}

/** The home page of a proposal with its theme, small, as the site will look. */
function SitePreview({ proposal, title }: { proposal: SiteProposal; title: string }) {
  const site = useEditorStore((state) => state.site);
  const [fonts, setFonts] = useState<string | null>(null);
  const tokens = site ? proposalTokens(site.tokens, proposal.tokens) : null;
  const page = createPage({
    id: 'proposal',
    title: proposal.pages[0]!.title,
    children: proposal.pages[0]!.blocks,
  });
  // The theme's two fonts, and the handwritten one when a heading has a word in it.
  const fontIds = tokens ? siteFontIds(tokens, [page], registry).join(' ') : '';
  useEffect(() => {
    if (!fontIds) return;
    let current = true;
    void previewFontCss(fontIds.split(' ')).then((css) => {
      if (current) setFonts(css);
    });
    return () => {
      current = false;
    };
  }, [fontIds]);
  if (!site || !tokens || fonts === null) return null;
  const html = renderDocument(page, {
    registry,
    tokens,
    settings: site.settings,
    mode: 'publish',
    head: `<style>${fonts}</style>`,
  });
  return (
    <div className="site-proposal__preview">
      {/* No scripts and no links that lead anywhere: only a picture of the page. */}
      <iframe title={title} srcDoc={html} sandbox="" tabIndex={-1} loading="lazy" />
    </div>
  );
}

/**
 * The site the snail made, in words and in a small picture: its world, its direction and the
 * pictures it will paint, its colours and fonts, and its pages. "Приеми" makes it (saying how far
 * it is), "Откажи" leaves the site as it is. Once made, "Върни както беше" puts the old one back,
 * and the snail paints the pictures one by one (it says where it is, and can be stopped).
 */
export function SiteProposalCard({
  proposal,
  projectId,
  autoApply,
}: {
  proposal: SiteProposal;
  projectId: string;
  autoApply: boolean;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const run = useSiteRuns((state) => state.runs[proposal.id]);
  const ownPictures = useSiteArt(
    (state) => state.source === 'site' && state.proposalId === proposal.id,
  );
  const decision = useAssistantStore((state) => state.decisions[proposal.id]);
  const undoRef = useRef<HTMLButtonElement>(null);
  const state = run?.state;
  const [review, setReview] = useState<SiteLayoutReview | null>(null);
  const reviewTask = useRef<Promise<SiteLayoutReview> | null>(null);
  const checkedProposal = review?.proposal ?? proposal;

  useEffect(() => {
    const site = useEditorStore.getState().site;
    if (!site || decision) return;
    const task = reviewSiteLayout(proposal, site.tokens, site.settings).catch(
      (): SiteLayoutReview => ({ proposal, status: 'unknown' }),
    );
    reviewTask.current = task;
    let active = true;
    void task.then((result) => {
      if (active) setReview(result);
    });
    return () => {
      active = false;
    };
  }, [proposal, decision]);

  useLayoutEffect(() => {
    if (state === 'applied') undoRef.current?.focus();
  }, [state]);

  const accept = async () => {
    const runs = useSiteRuns.getState();
    runs.set(proposal.id, { state: 'applying', step: 0, total: proposal.pages.length * 2 });
    announce(t('editor.assistant.site.applying'));
    try {
      const checked = await reviewTask.current;
      if (checked?.status === 'clipped') {
        runs.set(proposal.id, { state: 'failed' });
        announce(t('editor.assistant.site.layout.clipped'));
        return;
      }
      await autosaver.flush();
      // The land behind the opening is painted first, so the site has its world at once.
      const ready = checked?.proposal ?? proposal;
      const landed = await landedProposal(projectId, ready);
      const applied = await applySiteProposal(projectId, landed, undefined, (step, total) =>
        runs.set(proposal.id, { state: 'applying', step, total }),
      );
      await loadIntoEditor(projectId, applied.homeId);
      runs.set(proposal.id, { state: 'applied', applied, illustrated: landed !== ready });
      useAssistantStore.getState().decide(proposal.id, 'accepted');
      useAssistantStore.getState().setSiteMode(false);
      announce(t('editor.assistant.site.applied', { count: applied.pageIds.length }));
      if (!lessMotion()) showSiteBuilt(proposal.id, i18n.language, t);
      if (proposal.art.length) {
        useSiteArt.setState({ source: 'site', proposalId: proposal.id });
        void paintSite(projectId, proposal.art, applied.pageIds);
      }
    } catch {
      runs.set(proposal.id, { state: 'failed' });
      announce(t('editor.assistant.site.applyFailed'));
    } finally {
      // The sketch of the plan makes room for the site.
      const store = useAssistantStore.getState();
      store.setBuildsAtOnce(false);
      store.setSiteConcept(null);
      store.setSiteProgress(null);
    }
  };

  // On an empty page the snail builds without asking (it can be taken back).
  const atOnce = useAssistantStore((store) => store.buildsAtOnce);
  const started = useRef(false);
  useEffect(() => {
    if (!atOnce || !autoApply || run || decision || started.current) return;
    started.current = true;
    void accept();
  });

  const undo = async () => {
    const applied = run?.applied;
    if (!applied) return;
    useSiteArt.getState().stop();
    useSiteRuns.getState().set(proposal.id, { state: 'restoring', applied });
    try {
      await autosaver.flush();
      await restoreSite(projectId, applied);
      await loadIntoEditor(projectId, applied.homeId);
      useSiteRuns.getState().set(proposal.id, { state: 'restored' });
      useAssistantStore.getState().decide(proposal.id, 'undone');
      announce(t('editor.assistant.site.restored'));
    } catch {
      useSiteRuns.getState().set(proposal.id, { state: 'applied', applied });
      announce(t('editor.assistant.site.restoreFailed'));
    }
  };

  const made = state === 'applied' || state === 'restoring';
  return (
    <section aria-labelledby={titleId} className="assistant-proposal site-proposal">
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.site.proposalTitle', { name: proposal.world.name })}
      </h3>
      {!made && (
        <SitePreview
          proposal={checkedProposal}
          title={t('editor.assistant.site.previewTitle', { name: proposal.world.name })}
        />
      )}
      {decision !== 'discarded' && state !== 'restored' && (
        <p className="assistant-proposal__state" role="status">
          {t(
            review
              ? `editor.assistant.site.layout.${review.status}`
              : 'editor.assistant.site.layout.checking',
          )}
        </p>
      )}

      {state === 'applying' || state === 'restoring' ? (
        <p className="assistant-proposal__state" role="status">
          {state === 'applying'
            ? t('editor.assistant.site.progress', { step: run?.step ?? 0, total: run?.total ?? 1 })
            : t('editor.assistant.site.restoring')}
        </p>
      ) : state === 'applied' ? (
        <div className="assistant-proposal__actions site-proposal__made">
          <p className="assistant-proposal__state">
            <CircleCheck className="icon" aria-hidden="true" />
            {t('editor.assistant.site.appliedState')}
          </p>
          <button
            ref={undoRef}
            type="button"
            className="button button--small"
            onClick={() => void undo()}
          >
            <Undo2 className="icon" aria-hidden="true" />
            {t('editor.assistant.site.undo')}
          </button>
          <details className="site-why site-proposal__extras">
            <summary>{t('editor.assistant.site.siteActions')}</summary>
            <button
              type="button"
              className="button button--small"
              onClick={() => replaySite(proposal.id, i18n.language, t)}
            >
              <Film className="icon" aria-hidden="true" />
              {t('editor.assistant.site.replay')}
            </button>
            <StyleChoices proposal={proposal} projectId={projectId} />
          </details>
          {ownPictures && (
            <>
              <PictureGallery illustrated={run?.illustrated ?? false} />
              <PaintingProgress />
            </>
          )}
        </div>
      ) : state === 'restored' || decision === 'discarded' ? (
        <p className="assistant-proposal__state">
          <CircleSlash className="icon" aria-hidden="true" />
          {t(
            state === 'restored'
              ? 'editor.assistant.site.restoredState'
              : 'editor.assistant.discardedState',
          )}
        </p>
      ) : (
        <div className="assistant-proposal__actions">
          {state === 'failed' && review?.status !== 'clipped' && (
            <p className="assistant-proposal__state" role="alert">
              {t('editor.assistant.site.applyFailed')}
            </p>
          )}
          <button
            type="button"
            className="button button--primary button--small"
            disabled={!review || review.status === 'clipped'}
            onClick={() => void accept()}
          >
            <CircleCheck className="icon" aria-hidden="true" />
            {t('editor.assistant.site.accept')}
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => {
              useAssistantStore.getState().decide(proposal.id, 'discarded');
              announce(t('editor.assistant.discarded'));
            }}
          >
            {t('editor.assistant.discard')}
          </button>
        </div>
      )}
    </section>
  );
}
