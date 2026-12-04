import { announce } from '@ssb/a11y';
import { fontById, registry, renderDocument, siteFontIds } from '@ssb/blocks';
import { createPage, tokensSchema } from '@ssb/schema';
import { CircleCheck, CircleSlash, Film, Paintbrush, RotateCcw, Undo2 } from 'lucide-react';
import { type FormEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import { loadIntoEditor } from '../editorLoader';
import { useEditorStore } from '../editorStore';
import { previewFontCss } from '../preview/previewFonts';
import { autosaver } from '../save/autosave';
import { useAssistantStore } from './assistantStore';
import { Snail } from '../../art/snail/Snail';
import { replaySite, showSiteBuilt } from './BuildShow';
import { paintSite, repaint, useSiteArt } from './siteArt';
import { landedProposal } from './siteLand';
import { applyStyle } from './siteStyle';
import { sketchDone } from './sketchTime';
import { answersAsText, type SiteProposal, type SiteQuestions } from './siteParts';
import { type AppliedSite, applySiteProposal, restoreSite } from './siteProposal';

/** What happened to each site proposal, by its id: kept while the editor is open. */
interface SiteRun {
  state: 'applying' | 'applied' | 'restoring' | 'restored' | 'failed';
  step?: number;
  total?: number;
  applied?: AppliedSite;
}
export const useSiteRuns = create<{
  runs: Readonly<Record<string, SiteRun>>;
  set(id: string, run: SiteRun): void;
}>()((set) => ({
  runs: {},
  set: (id, run) => set((state) => ({ runs: { ...state.runs, [id]: run } })),
}));

/**
 * The snail's questions about a site: each with ready answers to press (one at a time, like
 * radio buttons, as pressed buttons), a field for one's own words, and "Реши ти". The answers go
 * as one message. After they are sent, the card says what was answered.
 */
export function SiteQuestionsCard({
  questions,
  active,
  onAnswer,
}: {
  questions: SiteQuestions['questions'];
  /** Only the last answer's questions can be answered. */
  active: boolean;
  onAnswer(text: string): void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const decide = t('editor.assistant.site.decide');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSent(true);
    onAnswer(answersAsText(questions, answers, decide));
  };

  return (
    <section aria-labelledby={titleId} className="assistant-proposal site-questions">
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.site.questionsTitle')}
      </h3>
      <form onSubmit={submit}>
        {questions.map((question) => (
          <fieldset
            key={question.id}
            className="site-questions__question"
            disabled={!active || sent}
          >
            <legend className="site-questions__text">{question.text}</legend>
            <div className="site-questions__options">
              {question.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="chip"
                  aria-pressed={answers[question.id] === option}
                  onClick={() => setAnswers((current) => ({ ...current, [question.id]: option }))}
                >
                  {option}
                </button>
              ))}
            </div>
            <label className="site-questions__own">
              <span className="visually-hidden">
                {t('editor.assistant.site.ownAnswer', { question: question.text })}
              </span>
              <input
                type="text"
                className="field__input"
                placeholder={t('editor.assistant.site.ownPlaceholder')}
                value={
                  question.options.includes(answers[question.id] ?? '')
                    ? ''
                    : (answers[question.id] ?? '')
                }
                onChange={(event) =>
                  setAnswers((current) => ({ ...current, [question.id]: event.target.value }))
                }
              />
            </label>
          </fieldset>
        ))}
        {active && !sent && (
          <div className="assistant-proposal__actions">
            <button type="submit" className="button button--primary button--small">
              {t('editor.assistant.site.sendAnswers')}
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                setSent(true);
                onAnswer(answersAsText(questions, {}, decide));
              }}
            >
              {decide}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

const brushName = (brush: string) =>
  (({ flux: 'FLUX', sdxl: 'SDXL' }) as Record<string, string>)[brush] ?? brush;

/** The pictures of the site, each with where it is, and a way to paint one again. */
function PictureGallery() {
  const { t } = useTranslation();
  const pictures = useSiteArt((state) => state.pictures);
  if (!pictures.length) return null;
  return (
    <ul className="site-pictures" aria-label={t('editor.assistant.site.gallery')}>
      {pictures.map((picture, index) => {
        const name = t(`editor.assistant.site.picture.${picture.slot.slot}`);
        const waiting = picture.waiting;
        const state =
          picture.state === 'done'
            ? t('editor.assistant.site.pictureState.done')
            : picture.state === 'drawing'
              ? t('editor.assistant.site.pictureState.drawing')
              : picture.state === 'failed'
                ? t(`editor.assistant.site.pictureState.${picture.reason ?? 'stopped'}`)
                : waiting && waiting.phase !== 'queued'
                  ? t(`editor.assistant.site.pictureState.${waiting.phase}`)
                  : waiting?.position !== undefined
                    ? t('editor.assistant.site.pictureState.queued', {
                        position: waiting.position,
                        minutes: Math.max(1, Math.round((waiting.seconds ?? 60) / 60)),
                      })
                    : t('editor.assistant.site.pictureState.starting');
        return (
          <li key={`${picture.slot.slot}-${picture.slot.blockId}`} className="site-pictures__item">
            <span className="site-pictures__frame" aria-hidden="true">
              {picture.url ? (
                <img src={picture.url} alt="" />
              ) : picture.state === 'failed' ? (
                <Snail feeling="oops" />
              ) : (
                <Snail play={['paint']} />
              )}
            </span>
            <span>
              <strong>{name}</strong> – {state}
            </span>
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

/**
 * Where the painting of a site's pictures is – the place, the queue and the minutes, or the
 * snail drawing it – and how many are left, with a way to stop. Nothing while none is painted.
 */
function PaintingProgress() {
  const { t } = useTranslation();
  const waiting = useSiteArt((state) => state.waiting);
  const left = useSiteArt((state) => state.left);
  const showing = useSiteArt((state) => state.showing);
  if (!waiting && !showing) return null;
  return (
    <>
      <p className="site-proposal__painting">
        <Paintbrush className="icon" aria-hidden="true" />
        {showing
          ? t('editor.assistant.site.drawingNow', { name: showing.name })
          : waiting
            ? t(`editor.assistant.site.wait.${waiting.phase}`, {
                name: t(`editor.assistant.site.slots.${waiting.slot.slot}`),
                position: waiting.position ?? 0,
                minutes: Math.max(1, Math.round((waiting.seconds ?? 60) / 60)),
              })
            : ''}
        {waiting?.brush &&
          !showing &&
          ` ${t('editor.assistant.site.brush', { name: brushName(waiting.brush) })}`}
        {left > 0 && ` ${t('editor.assistant.site.left', { count: left })}`}
      </p>
      <button
        type="button"
        className="button button--ghost button--small"
        onClick={() => useSiteArt.getState().stop()}
      >
        {t('editor.assistant.site.stopPainting')}
      </button>
    </>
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
  const tokens = site
    ? tokensSchema.parse({
        colors: { ...site.tokens.colors, ...proposal.tokens.colors },
        fonts: { ...site.tokens.fonts, ...proposal.tokens.fonts },
        spacing: { ...site.tokens.spacing, ...proposal.tokens.spacing },
        radii: { ...site.tokens.radii, ...proposal.tokens.radii },
      })
    : null;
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
}: {
  proposal: SiteProposal;
  projectId: string;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const run = useSiteRuns((state) => state.runs[proposal.id]);
  const decision = useAssistantStore((state) => state.decisions[proposal.id]);
  const undoRef = useRef<HTMLButtonElement>(null);
  const state = run?.state;

  useLayoutEffect(() => {
    if (state === 'applied') undoRef.current?.focus();
  }, [state]);

  const accept = async () => {
    const runs = useSiteRuns.getState();
    runs.set(proposal.id, { state: 'applying', step: 0, total: proposal.pages.length * 2 });
    announce(t('editor.assistant.site.applying'));
    try {
      await autosaver.flush();
      // The land behind the opening is painted first, so the site has its world at once.
      const landed = await landedProposal(projectId, proposal);
      const applied = await applySiteProposal(projectId, landed, undefined, (step, total) =>
        runs.set(proposal.id, { state: 'applying', step, total }),
      );
      await sketchDone();
      await loadIntoEditor(projectId, applied.homeId);
      runs.set(proposal.id, { state: 'applied', applied });
      useAssistantStore.getState().decide(proposal.id, 'accepted');
      useAssistantStore.getState().setSiteMode(false);
      announce(t('editor.assistant.site.applied', { count: applied.pageIds.length }));
      showSiteBuilt(proposal.id, i18n.language, t);
      if (proposal.art.length) void paintSite(projectId, proposal.art, applied.pageIds);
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
    if (!atOnce || run || decision || started.current) return;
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

  const colours = Object.values(proposal.tokens.colors ?? {});
  const heading = proposal.tokens.fonts?.heading;
  const body = proposal.tokens.fonts?.body;
  // Once the site is made it is in the preview itself: its facts make room for what comes next.
  const made = state === 'applied' || state === 'restoring';
  const facts = (
    <>
      <SitePreview
        proposal={proposal}
        title={t('editor.assistant.site.previewTitle', { name: proposal.world.name })}
      />
      <dl className="site-proposal__facts">
        <div>
          <dt>{t('editor.assistant.site.direction')}</dt>
          <dd>{proposal.direction.name}</dd>
        </div>
        <div>
          <dt>{t('editor.assistant.site.colours')}</dt>
          <dd>
            <span className="site-proposal__swatches" aria-hidden="true">
              {colours.map((colour) => (
                <span key={colour} style={{ backgroundColor: colour }} />
              ))}
            </span>
            <span className="visually-hidden">{colours.join(', ')}</span>
          </dd>
        </div>
        {heading && body && (
          <div>
            <dt>{t('editor.assistant.site.fonts')}</dt>
            <dd>
              {fontById(heading).name} · {fontById(body).name}
            </dd>
          </div>
        )}
        <div>
          <dt>{t('editor.assistant.site.pages')}</dt>
          <dd>
            <ul className="site-proposal__pages">
              {proposal.pages.map((page) => (
                <li key={page.title}>
                  {t('editor.assistant.site.pageLine', {
                    title: page.title,
                    count: page.blocks.filter(
                      (block) => !['navigation', 'footer'].includes(block.type),
                    ).length,
                  })}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        {proposal.art.length > 0 && (
          <div>
            <dt>{t('editor.assistant.site.pictures', { style: proposal.kit.name })}</dt>
            <dd>
              {proposal.art.map((slot) => t(`editor.assistant.site.slots.${slot.slot}`)).join(', ')}
            </dd>
          </div>
        )}
      </dl>
    </>
  );
  return (
    <section aria-labelledby={titleId} className="assistant-proposal site-proposal">
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.site.proposalTitle', { name: proposal.world.name })}
      </h3>
      <p className="site-proposal__idea">{proposal.world.idea}</p>
      {made ? (
        <details className="site-why">
          <summary>{t('editor.assistant.site.details')}</summary>
          {facts}
        </details>
      ) : (
        facts
      )}

      <details className="site-why">
        <summary>{t('editor.assistant.site.why')}</summary>
        <p>
          {t('editor.assistant.site.whyText', {
            world: proposal.world.name,
            idea: proposal.world.idea,
            direction: proposal.direction.name,
            kit: proposal.kit.name,
          })}
          {proposal.landscape &&
            ` ${t('editor.assistant.site.whyLand', {
              land: t(`editor.assistant.site.land.${proposal.landscape.kind}`),
              time: t(`editor.assistant.site.time.${proposal.landscape.time}`),
            })}`}
        </p>
      </details>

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
          <button
            type="button"
            className="button button--small"
            onClick={() => replaySite(proposal.id, i18n.language, t)}
          >
            <Film className="icon" aria-hidden="true" />
            {t('editor.assistant.site.replay')}
          </button>
          <StyleChoices proposal={proposal} projectId={projectId} />
          <PaintingProgress />
          <PictureGallery />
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
          {state === 'failed' && (
            <p className="assistant-proposal__state" role="alert">
              {t('editor.assistant.site.applyFailed')}
            </p>
          )}
          <button
            type="button"
            className="button button--primary button--small"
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
