import { Chat, useChat } from '@ai-sdk/react';
import { announce } from '@ssb/a11y';
import { DefaultChatTransport } from 'ai';
import { CircleCheck, CircleSlash, RotateCcw, Send, Square, Undo2, Volume2, X } from 'lucide-react';
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { apiUrl } from '../../api/client';
import { Snail } from '../../art/snail/Snail';
import {
  drawAgain,
  endDrawing,
  finishDrawing,
  receiveDrawingPart,
  stopDrawing,
} from '../../paint/drawings/drawingConductor';
import { canvasContext, canvasSnapshot, usePaintBridge } from '../../paint/drawings/paintBridge';
import { useOnline } from '../../utils/useOnline';
import { useEditorStore } from '../editorStore';
import { useHistoryActions } from '../useHistory';
import { autosaver } from '../save/autosave';
import { useAssistantStore } from './assistantStore';
import { showApplied } from './BuildShow';
import { AssistantConnection } from './AssistantConnection';
import { AssistantVoice } from './AssistantVoice';
import { SaveArtworkButton } from '../../workspace/MediaPicker';
import { useSelectionScope, type SelectionScope } from '../../workspace/selection';
import { artworkMatches, useArtworkScope, type ArtworkScope } from '../../workspace/artworkScope';
import { readAssistantReply, useAssistantSpeech } from './assistantSpeech';
import { type DrawingPart, drawingDataSchemas } from './drawingParts';
import {
  type AssistantMessage,
  describeProposal,
  messageContent,
  type Proposal,
  previewProposal,
  proposalSchema,
} from './proposal';
import { useVoiceStore } from '../voice/voiceStore';
import { useBuildShow } from './buildShowFrames';
import { afterWork, snailPhase, snailShow, useSnailMood } from './snailMood';
import { useSiteArt } from './siteArt';
import { SiteProposalCard, SiteQuestionsCard, TemplatePaintingCard } from './SiteCards';
import { SiteThinking } from './SiteThinking';
import { questionsAsText, siteDataSchemas } from './siteParts';

/** Requests for beginners, sent with one click. */
export const suggestionKeys = ['biggerText', 'contactForm', 'image', 'about'] as const;
const drawingSuggestionKeys = ['scene', 'detail', 'move'] as const;

/** A proposal in words, with Accept and Discard; after Accept, Undo for just that step. */
function ProposalCard({
  proposal,
  onDone,
  sequence = 1,
}: {
  proposal: Proposal;
  onDone(): void;
  sequence?: number;
}) {
  const { t, i18n } = useTranslation();
  const { undo } = useHistoryActions();
  const decision = useAssistantStore((state) => state.decisions[proposal.id]);
  const step = useAssistantStore((state) => state.steps[proposal.id]);
  const shown = useAssistantStore((state) => state.shown?.id === proposal.id);
  const { show, decide } = useAssistantStore.getState();
  const canUndo = useEditorStore((state) => !!step && state.history.past.at(-1) === step);
  const undoRef = useRef<HTMLButtonElement>(null);
  // The words describe the page the proposal was made for, so they stay after it is accepted.
  const [lines] = useState(() => {
    const page = useEditorStore.getState().page;
    return page &&
      page.id === proposal.pageId &&
      previewProposal(page, proposal.operations, proposal.scope)
      ? describeProposal(page, proposal.operations, i18n.language, t)
      : null;
  });
  const [stale, setStale] = useState(lines === null);

  useLayoutEffect(() => {
    if (decision === 'accepted') undoRef.current?.focus();
  }, [decision]);

  const accept = () => {
    const editor = useEditorStore.getState();
    if (!editor.page || !previewProposal(editor.page, proposal.operations, proposal.scope)) {
      setStale(true);
      decide(proposal.id, 'discarded');
      announce(t('editor.assistant.stale'));
      return;
    }
    const accepted = t('editor.assistant.accepted', { count: proposal.operations.length });
    // The change is built in front of people in the view that is open (unless it was watched).
    showApplied(proposal.id, editor.page, proposal.operations, i18n.language, t, accepted);
    editor.apply(proposal.operations, t('editor.assistant.stepLabel'));
    decide(proposal.id, 'accepted', useEditorStore.getState().history.past.at(-1));
    useSnailMood.getState().react({ feeling: 'thumbsUp' });
    announce(accepted);
  };

  const discard = () => {
    decide(proposal.id, 'discarded');
    useSnailMood.getState().react({ feeling: 'shrug' });
    announce(t('editor.assistant.discarded'));
    onDone();
  };

  const undoStep = () => {
    undo();
    decide(proposal.id, 'undone');
    useSnailMood.getState().react({ feeling: 'oops' });
    onDone();
  };

  const titleId = useId();
  const list = lines && (
    <ul className="assistant-proposal__list">
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby={titleId} className="assistant-proposal" data-shown={shown}>
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.proposalTitle', { count: proposal.operations.length })}
        {sequence > 1 && (
          <span className="visually-hidden">
            {' '}
            {t('editor.assistant.cardSequence', { number: sequence })}
          </span>
        )}
      </h3>
      {list &&
        (decision || stale ? (
          <details className="assistant-proposal__details">
            <summary>{t('editor.assistant.proposalDetails')}</summary>
            {list}
          </details>
        ) : (
          list
        ))}
      {stale ? (
        <p className="assistant-proposal__state">{t('editor.assistant.stale')}</p>
      ) : decision === 'accepted' ? (
        <div className="assistant-proposal__actions">
          <p className="assistant-proposal__state">
            <CircleCheck className="icon" aria-hidden="true" />
            {t('editor.assistant.acceptedState')}
          </p>
          {canUndo && (
            <button ref={undoRef} type="button" className="button button--small" onClick={undoStep}>
              <Undo2 className="icon" aria-hidden="true" />
              {t('editor.assistant.undo')}
            </button>
          )}
        </div>
      ) : decision ? (
        <p className="assistant-proposal__state">
          <CircleSlash className="icon" aria-hidden="true" />
          {t(`editor.assistant.${decision}State`)}
        </p>
      ) : (
        <div className="assistant-proposal__actions">
          <button type="button" className="button button--primary button--small" onClick={accept}>
            <CircleCheck className="icon" aria-hidden="true" />
            {t('editor.assistant.accept')}
          </button>
          <button type="button" className="button button--small" onClick={discard}>
            {t('editor.assistant.discard')}
          </button>
          {!shown && (
            <button
              type="button"
              className="button button--ghost button--small"
              onClick={() => {
                show(proposal);
                announce(t('editor.assistant.shownAgain'));
              }}
            >
              {t('editor.assistant.showInPreview')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** What the assistant drew, with drawing it again and taking it away. */
function DrawingCard({ drawing, sequence = 1 }: { drawing: DrawingPart; sequence?: number }) {
  const { t } = useTranslation();
  const projectId = useEditorStore((state) => state.projectId);
  const titleId = useId();
  const engine = usePaintBridge((state) => state.engine);
  // A drawing drawn again in the place of another keeps the other's id on the painting.
  const onPainting = drawing.replaces ?? drawing.id;
  const there = usePaintBridge((state) => state.drawings.some((item) => item.id === onPainting));
  const applied = usePaintBridge((state) =>
    state.drawings.some(
      (item) =>
        item.id === onPainting && (!drawing.image || item.image?.dataUrl === drawing.image.dataUrl),
    ),
  );
  const approved = useAssistantStore((state) => state.decisions[drawing.id] === 'accepted');
  const candidate = drawing.review?.needsApproval && !(approved && applied);
  return (
    <section className="assistant-drawing" aria-labelledby={titleId}>
      <h3 id={titleId} className="assistant-drawing__title">
        {t(
          candidate ? 'editor.assistant.drawing.candidateTitle' : 'editor.assistant.drawing.title',
          { name: drawing.name },
        )}
        {sequence > 1 && (
          <span className="visually-hidden">
            {' '}
            {t('editor.assistant.cardSequence', { number: sequence })}
          </span>
        )}
      </h3>
      {drawing.image && (
        <img
          className="assistant-drawing__preview"
          data-transparent={drawing.image.background === 'transparent' || undefined}
          src={drawing.image.dataUrl}
          alt={drawing.name}
        />
      )}
      <p className="assistant-drawing__text">
        {drawing.image
          ? t('editor.assistant.drawing.painted', {
              width: drawing.image.width,
              height: drawing.image.height,
            })
          : t('editor.assistant.drawing.style', {
              style: drawing.style.description ?? t(`paint.drawings.styles.${drawing.style.kind}`),
              count: drawing.strokes.length,
            })}
      </p>
      {drawing.image?.background === 'transparent' && (
        <p className="assistant-drawing__text">{t('editor.assistant.drawing.transparent')}</p>
      )}
      {candidate && (
        <p className="assistant-drawing__text">{t('editor.assistant.drawing.reviewHint')}</p>
      )}
      <div className="assistant-proposal__actions">
        {drawing.image && projectId && (
          <SaveArtworkButton
            projectId={projectId}
            dataUrl={drawing.image.dataUrl}
            name={drawing.name}
          />
        )}
        {drawing.image && (
          <a
            className="button button--small"
            href={drawing.image.dataUrl}
            download={`${drawing.name}.png`}
          >
            {t('editor.assistant.drawing.download')}
          </a>
        )}
        <button
          type="button"
          className="button button--small"
          onClick={() => {
            if (
              drawing.selection &&
              !artworkMatches(usePaintBridge.getState().drawings, drawing.selection)
            ) {
              announce(t('invalidTarget', { ns: 'workspace' }));
              return;
            }
            void (candidate ? endDrawing(drawing) : drawAgain(drawing))
              .then(() => {
                if (drawing.review) useAssistantStore.getState().decide(drawing.id, 'accepted');
              })
              .catch(() => announce(t('editor.assistant.artError')));
          }}
        >
          <RotateCcw className="icon" aria-hidden="true" />
          {t(
            candidate
              ? 'editor.assistant.drawing.acceptCandidate'
              : 'editor.assistant.drawing.again',
          )}
        </button>
        {engine && there && !candidate && (
          <button
            type="button"
            className="button button--small button--ghost"
            onClick={() => {
              if (engine.removeDrawing(onPainting)) {
                useSnailMood.getState().react({ feeling: 'surprised' });
                announce(t('paint.drawings.removed', { name: drawing.name }));
              }
            }}
          >
            {t('editor.assistant.drawing.remove')}
          </button>
        )}
      </div>
    </section>
  );
}

function Message({
  message,
  onDone,
  sequence = 1,
  projectId,
  onAnswer,
  last = false,
}: {
  message: AssistantMessage;
  /** Puts focus back in the message field after a proposal is settled. */
  onDone?: () => void;
  sequence?: number;
  projectId?: string;
  /** Sends the answers to the snail's questions about a site. */
  onAnswer?: (text: string) => void;
  /** The last message: only its questions can still be answered. */
  last?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { text, proposal, drawing, questions, site } = messageContent(message);
  const mine = message.role === 'user';
  return (
    <li className={`assistant-message assistant-message--${mine ? 'user' : 'assistant'}`}>
      {!mine && (
        <Snail
          className="assistant-message__avatar"
          feeling={proposal ? 'pointRight' : drawing ? 'proud' : 'happy'}
        />
      )}
      <div className="assistant-message__bubble">
        {/* Who speaks, for screen readers: the eyes see it in the side and the colour. */}
        <p className="visually-hidden">
          {mine ? t('editor.assistant.you') : t('editor.assistant.name')}
        </p>
        {!questions &&
          !site &&
          text
            .split(/\n+/)
            .filter(Boolean)
            .map((paragraph, index) => (
              <p key={index} className="assistant-message__text">
                {paragraph}
              </p>
            ))}
        {proposal && onDone && (
          <ProposalCard proposal={proposal} onDone={onDone} sequence={sequence} />
        )}
        {drawing && onDone && <DrawingCard drawing={drawing} sequence={sequence} />}
        {questions && onAnswer && (
          <SiteQuestionsCard questions={questions.questions} active={last} onAnswer={onAnswer} />
        )}
        {site && projectId && (
          <SiteProposalCard proposal={site} projectId={projectId} autoApply={last} />
        )}
        {!mine && !questions && !site && text && onDone && (
          <button
            type="button"
            className="button button--small button--ghost assistant-message__read"
            onClick={() => readAssistantReply(text, i18n.language)}
          >
            <Volume2 className="icon" aria-hidden="true" />
            {t('editor.assistant.speech.read')}
          </button>
        )}
      </div>
    </li>
  );
}

/** The conversation with the assistant: its messages, the suggestions and the message field. */
export function AssistantChat({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const localReady = useAssistantStore((state) => state.localReady);
  const connected = online || localReady;
  const painting = usePaintBridge((state) => !!state.engine);
  const suggestions = painting
    ? drawingSuggestionKeys.map((key) => t(`editor.assistant.drawSuggestions.${key}`))
    : suggestionKeys.map((key) => t(`editor.assistant.suggestions.${key}`));
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [empty, setEmpty] = useState(false);

  // The conversation of this project, kept in the store (it outlives this component).
  const [chat] = useState(() => {
    const capture: { page: SelectionScope | null; art: ArtworkScope | null } = {
      page: null,
      art: null,
    };
    const kept = useAssistantStore.getState().chat;
    if (kept?.id === `assistant-${projectId}`) return kept;
    const created = new Chat<AssistantMessage>({
      id: `assistant-${projectId}`,
      transport: new DefaultChatTransport<AssistantMessage>({
        api: apiUrl(`/projects/${encodeURIComponent(projectId)}/assistant/chat`),
        credentials: 'include',
        // Look fetch up on every call, so mocks installed after start-up still see the requests.
        fetch: (input, init) => globalThis.fetch(input, init),
        prepareSendMessagesRequest: async ({ messages, body, trigger }) => {
          // A retry keeps the original permission boundary; a new message captures a new one.
          if (trigger !== 'regenerate-message') {
            capture.page = useSelectionScope.getState().target;
            capture.art = useArtworkScope.getState().target;
            useSelectionScope.getState().setTarget(null);
            useArtworkScope.getState().setTarget(null);
          }
          await autosaver.flush();
          const { page, pageVersion, selectedBlockId } = useEditorStore.getState();
          let canvas = capture.page ? null : canvasContext();
          if (capture.art) {
            if (!canvas || !artworkMatches(usePaintBridge.getState().drawings, capture.art))
              throw new Error('The artwork changed');
            canvas = {
              ...canvas,
              selected: capture.art.id,
              drawings: canvas.drawings.filter((drawing) => drawing.id === capture.art!.id),
            };
          }
          const image = canvas && !capture.art ? await canvasSnapshot() : undefined;
          return {
            body: {
              ...body,
              rendering: 'image',
              pageId: page?.id,
              pageVersion,
              selectedBlockId: capture.page?.id ?? selectedBlockId,
              language: i18n.language,
              ...(useAssistantStore.getState().siteMode ? { site: true } : {}),
              ...(capture.art ? { editRegion: capture.art.region } : {}),
              ...(canvas ? { canvas: { ...canvas, ...(image ? { image } : {}) } } : {}),
              messages: messages.map((message, index) => ({
                ...message,
                parts: message.parts
                  // The snail's questions about a site go as words, so it knows what it asked.
                  .map((part) =>
                    part.type === 'data-site-questions'
                      ? { type: 'text' as const, text: questionsAsText(part.data.questions) }
                      : part,
                  )
                  .filter((part) => part.type === 'text')
                  .map((part) =>
                    index === messages.length - 1 && message.role === 'user' && capture.page
                      ? {
                          ...part,
                          text: `Change ONLY the selected website block ${capture.page.id} and its descendants. Return website operations only. Do not edit ancestors or siblings. Request: ${part.text}`,
                        }
                      : index === messages.length - 1 && message.role === 'user' && capture.art
                        ? {
                            ...part,
                            text: `Edit the selected illustration ${capture.art.id} ONLY inside the chosen region ${JSON.stringify(capture.art.region)} in percent coordinates. Return an edited image. Preserve the subject and its style. Request: ${part.text}`,
                          }
                        : part,
                  ),
              })),
            },
          };
        },
      }),
      dataPartSchemas: { proposal: proposalSchema, ...drawingDataSchemas, ...siteDataSchemas },
      // What the assistant draws goes onto the painting as it comes.
      onData: (part) => {
        if (part.type === 'data-site-progress') {
          useAssistantStore.getState().setSiteProgress(part.data);
          return;
        }
        if (part.type === 'data-site-concept') {
          useAssistantStore.getState().setSiteConcept(part.data);
          return;
        }
        if (part.type === 'data-site-questions') {
          useAssistantStore.getState().setSiteMode(true);
          return;
        }
        if (part.type === 'data-site-proposal') {
          // On an empty page there is nothing to lose: the snail builds at once, and what it
          // made can be taken back.
          const page = useEditorStore.getState().page;
          useAssistantStore.getState().setBuildsAtOnce(page?.root.children.length === 0);
          useAssistantStore.getState().setSiteMode(false);
          return;
        }
        if (part.type === 'data-proposal') {
          if (capture.art) throw new Error('Artwork edits cannot change the website');
          // This annotation comes from our captured selection, never from model output.
          if (capture.page) part.data.scope = capture.page;
          else delete part.data.scope;
        } else if (
          capture.page &&
          (part.type.startsWith('data-drawing') || part.type === 'data-stroke')
        ) {
          throw new Error('Selection-only requests cannot change the painting');
        } else if (capture.art) {
          if (part.type === 'data-drawing' || part.type === 'data-drawing-candidate') {
            part.data.replaces = capture.art.id;
            part.data.selection = capture.art;
            part.data.review = { needsApproval: true, issues: part.data.review?.issues ?? [] };
          } else if (part.type === 'data-drawing-change') {
            throw new Error('A region edit must return an image preview');
          } else if (part.type === 'data-generation-progress') receiveDrawingPart(part);
          // No streamed strokes or automatic replacement before explicit acceptance.
        } else {
          if (part.type === 'data-drawing' || part.type === 'data-drawing-candidate')
            delete part.data.selection;
          receiveDrawingPart(part);
        }
      },
    });
    useAssistantStore.getState().keepChat(created);
    return created;
  });
  const { messages, sendMessage, status, error, regenerate, stop, clearError } =
    useChat<AssistantMessage>({ chat });
  const drawingInProgress = usePaintBridge((state) => state.drawingInProgress);
  const siteProgress = useAssistantStore((state) => state.siteProgress);
  const siteMode = useAssistantStore((state) => state.siteMode);
  const templatePainting = useSiteArt((state) => state.source === 'template');
  const progress = usePaintBridge((state) => state.generationProgress);
  const networkBusy = status === 'submitted' || status === 'streaming';
  // Nothing is being thought of any more (a site that is built at once clears it itself).
  useEffect(() => {
    const store = useAssistantStore.getState();
    if (networkBusy || store.buildsAtOnce) return;
    store.setSiteProgress(null);
    store.setSiteConcept(null);
  }, [networkBusy]);
  const busy = networkBusy || drawingInProgress;
  const listening = useVoiceStore((state) => state.handsFree && state.listening);
  const speaking = useVoiceStore((state) => state.speaking);

  const building = useBuildShow((state) => state.show !== null);

  // The snail shows what the assistant does, here, in the head of the chat and on its button.
  const phase = snailPhase({
    connected,
    error: !!error,
    status,
    drawing: drawingInProgress,
    generating: drawingInProgress && !!progress,
    building,
    listening,
    speaking,
  });
  const lastPhase = useRef(phase);
  useEffect(() => {
    const mood = useSnailMood.getState();
    const after = afterWork(lastPhase.current, phase);
    lastPhase.current = phase;
    mood.setPhase(phase);
    // A reaction of a moment ago (hiding when stopped) is not covered by the end of the work.
    const recent = mood.at > 0 && performance.now() - mood.at < 1500;
    if (after && !recent) mood.react(after);
  }, [phase]);

  // An answer that ends (or is stopped) before its drawing does keeps what was drawn of it.
  useEffect(() => {
    if (!networkBusy) {
      stopDrawing();
      usePaintBridge.getState().setGenerationProgress(null);
      useAssistantStore.getState().setSiteProgress(null);
    }
  }, [networkBusy]);

  // A finished answer with a proposal shows it in the preview (until it is decided).
  const last = messages.at(-1);
  useAssistantSpeech(last, status === 'ready', i18n.language);
  const lastProposal = last && status === 'ready' ? messageContent(last).proposal : null;
  useEffect(() => {
    if (!lastProposal) return;
    const { decisions, show } = useAssistantStore.getState();
    if (!decisions[lastProposal.id]) show(lastProposal);
  }, [lastProposal]);

  // A request from elsewhere (a voice phrase that is no command) is sent like a typed one.
  const request = useAssistantStore((state) => state.request);
  useEffect(() => {
    if (!request || busy || !connected) return;
    if (error) clearError();
    useAssistantStore.getState().ask(null);
    void sendMessage({ text: request });
  }, [request, busy, error, connected, sendMessage, clearError]);

  // New words, or an answer that just finished: keep the latest message in view.
  useLayoutEffect(() => {
    const items = scrollRef.current?.querySelectorAll('.assistant-message');
    items?.[items.length - 1]?.scrollIntoView({ block: 'nearest' });
  }, [messages, status]);

  const send = (text: string) => {
    useSelectionScope.getState().setTarget(null);
    useArtworkScope.getState().setTarget(null);
    const request = text.trim();
    if (!request) {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    setEmpty(false);
    setDraft('');
    // A suggestion goes away once sent, so focus waits in the field for the next words.
    inputRef.current?.focus();
    void sendMessage({ text: request });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (connected && !busy) send(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter starts a new line (as in most chats).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  // While an answer streams in, it is shown but kept out of the log, so screen readers hear the
  // whole answer once instead of every word.
  const streaming = status === 'streaming' && last?.role === 'assistant' ? last : null;
  const finished = streaming ? messages.slice(0, -1) : messages;
  const cards = finished
    .filter((message) =>
      message.parts.some(
        (part) =>
          part.type === 'data-proposal' ||
          part.type === 'data-drawing' ||
          part.type === 'data-drawing-candidate',
      ),
    )
    .map((message) => message.id);
  const focusInput = () => inputRef.current?.focus();

  return (
    <div className="assistant" data-focus-fallback>
      <AssistantConnection />
      <div ref={scrollRef} className="assistant__conversation">
        {messages.length === 0 && (
          <div className="assistant__hello">
            <Snail className="assistant__hello-avatar" play={['arrive', 'wave']} />
            <p className="assistant__hello-text">
              {t(siteMode ? 'editor.assistant.site.hello' : 'editor.assistant.intro')}
            </p>
            <p className="assistant__empty">
              {t(siteMode ? 'editor.assistant.site.helloHint' : 'editor.assistant.empty')}
            </p>
            {/* Ideas to start with; they go once the conversation has begun. */}
            {!siteMode && (
              <ul
                aria-label={t('editor.assistant.suggestionsLabel')}
                className="assistant__suggestions"
              >
                {suggestions.map((text) => (
                  <li key={text}>
                    <button
                      type="button"
                      className="chip"
                      disabled={!connected || busy}
                      onClick={() => send(text)}
                    >
                      {text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {templatePainting && <TemplatePaintingCard />}
        <div role="log" aria-label={t('editor.assistant.log')} className="assistant__log">
          <ol>
            {finished.map((message, index) => (
              <Message
                key={message.id}
                message={message}
                onDone={focusInput}
                sequence={cards.indexOf(message.id) + 1}
                projectId={projectId}
                onAnswer={send}
                last={index === finished.length - 1 && status === 'ready'}
              />
            ))}
          </ol>
        </div>
        {streaming && (
          <ol aria-hidden="true" className="assistant__log assistant__log--streaming">
            <Message message={streaming} />
          </ol>
        )}
        {/* Asked, nothing written yet: the dots of someone typing (the status says it in words). */}
        {networkBusy && siteProgress && <SiteThinking />}
        {status === 'submitted' && (
          <div className="assistant-typing" aria-hidden="true">
            <Snail className="assistant-message__avatar" play={['think']} />
            <span className="assistant-typing__dots">
              <span />
              <span />
              <span />
            </span>
          </div>
        )}
      </div>

      <p role="status" className="assistant__status">
        {busy && siteProgress
          ? t(`editor.assistant.site.phases.${siteProgress.phase}`, {
              page: siteProgress.page ?? 1,
              pages: siteProgress.pages ?? 1,
            })
          : busy
            ? progress
              ? t(`editor.assistant.generation.${progress.phase}`, {
                  position: progress.position ?? 0,
                  seconds: Math.ceil(progress.seconds ?? 0),
                })
              : t('editor.assistant.thinking')
            : ''}
      </p>
      {!connected && (
        <p role="alert" className="assistant__problem">
          {t('editor.assistant.offline')}
        </p>
      )}
      {connected && error && (
        <div role="alert" className="assistant__problem">
          <p>
            {t(
              error.message.includes('site_failed')
                ? 'editor.assistant.site.failed'
                : error.name === 'TimeoutError' ||
                    /drawing_network_error|Failed to fetch|fetch failed|Load failed|Network ?Error|Network request failed|terminated/i.test(
                      error.message,
                    )
                  ? 'editor.assistant.networkError'
                  : error.message.includes('drawing_review_unavailable')
                    ? 'editor.assistant.reviewError'
                    : error.message.includes('assistant_busy')
                      ? 'editor.assistant.busyError'
                      : error.message.includes('drawing_quality_rejected')
                        ? 'editor.assistant.qualityError'
                        : error.message.includes('drawing_transparency_unavailable')
                          ? 'editor.assistant.transparencyError'
                          : error.message.includes('drawing_image_key_missing')
                            ? 'editor.assistant.imageKeyError'
                            : error.message.includes('drawing_image_timeout')
                              ? 'editor.assistant.imageTimeoutError'
                              : error.message.includes('drawing_image_')
                                ? 'editor.assistant.imageError'
                                : error.message.includes('drawing_quota')
                                  ? 'editor.assistant.quotaError'
                                  : error.message.includes('drawing_service_offline')
                                    ? 'editor.assistant.serviceError'
                                    : /drawing_key_(invalid|missing)/.test(error.message)
                                      ? 'editor.assistant.keyError'
                                      : error.message.includes('drawing_model_missing')
                                        ? 'editor.assistant.modelError'
                                        : error.message.includes('drawing_invalid_art')
                                          ? 'editor.assistant.artError'
                                          : error.message.includes('drawing_free_unavailable')
                                            ? 'editor.assistant.freeError'
                                            : error.message.includes('drawing_')
                                              ? 'editor.assistant.imageError'
                                              : 'editor.assistant.error',
            )}
          </p>
          <button
            type="button"
            className="button button--small"
            onClick={() => {
              clearError();
              void regenerate();
            }}
          >
            <RotateCcw className="icon" aria-hidden="true" />
            {t('editor.assistant.retry')}
          </button>
        </div>
      )}

      <form className="assistant__form" onSubmit={submit} noValidate>
        <AssistantVoice />
        <label htmlFor={inputId} className="visually-hidden">
          {t('editor.assistant.inputLabel')}
        </label>
        <p id={`${inputId}-hint`} className="visually-hidden">
          {t('editor.assistant.inputHint')}
        </p>
        <textarea
          ref={inputRef}
          id={inputId}
          data-focus-fallback-target
          rows={2}
          placeholder={t('editor.assistant.placeholder')}
          className="field__input assistant__input"
          value={draft}
          aria-invalid={empty || undefined}
          aria-describedby={[`${inputId}-hint`, empty && `${inputId}-error`]
            .filter(Boolean)
            .join(' ')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {empty && (
          <p id={`${inputId}-error`} className="field__error">
            {t('editor.assistant.emptyRequest')}
          </p>
        )}
        <div className="assistant__form-actions">
          {busy ? (
            <button
              type="button"
              className="assistant__round"
              aria-label={t('editor.assistant.stop')}
              title={t('editor.assistant.stop')}
              onClick={() => {
                useAssistantStore.setState({ request: null, queuedRequests: [] });
                useSnailMood.getState().react({ play: ['hide', 'idle'] });
                void stop();
                usePaintBridge.getState().setGenerationProgress(null);
                finishDrawing();
              }}
            >
              <Square className="icon" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              className="assistant__round assistant__round--send"
              aria-label={t('editor.assistant.send')}
              title={t('editor.assistant.send')}
              disabled={!connected}
            >
              <Send className="icon" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** The snail in the head of the chat: the work going on, else how it took the last thing. */
function MoodSnail({ className }: { className: string }) {
  const phase = useSnailMood((state) => state.phase);
  const reaction = useSnailMood((state) => state.reaction);
  const count = useSnailMood((state) => state.count);
  const show = snailShow(phase, reaction);
  return show.feeling ? (
    <Snail className={className} feeling={show.feeling} />
  ) : (
    <Snail className={className} play={show.play} cue={`${phase} ${count}`} />
  );
}

/** Minutes with nothing happening before the snail on the button falls asleep. */
const sleepAfter = 3 * 60_000;

/**
 * The snail on the assistant's button: it crawls in and waves, shows the work going on, falls
 * asleep after a while with nothing happening and wakes with a start when someone comes near.
 */
function LauncherSnail({ asleep, woken }: { asleep: boolean; woken: number }) {
  const phase = useSnailMood((state) => state.phase);
  const reaction = useSnailMood((state) => state.reaction);
  if (phase !== 'idle') {
    const show = snailShow(phase, reaction);
    return show.feeling ? (
      <Snail className="chat-launcher__avatar" feeling={show.feeling} />
    ) : (
      <Snail className="chat-launcher__avatar" play={show.play} cue={phase} />
    );
  }
  if (asleep) return <Snail className="chat-launcher__avatar" play={['sleep']} />;
  if (woken)
    return <Snail className="chat-launcher__avatar" play={['startle', 'idle']} cue={woken} />;
  return <Snail className="chat-launcher__avatar" play={['crawl', 'wave']} />;
}

/** The ids that tie the button to the chat (there is one editor at a time). */
const launcherId = 'assistant-launcher';
const windowId = 'assistant-window';

/**
 * The button of the assistant: the snail alone, in the bottom right corner of the sections beside
 * the site. It opens the chat in their place.
 */
export function AssistantLauncher() {
  const { t } = useTranslation();
  const projectId = useEditorStore((state) => state.projectId);
  const open = useAssistantStore((state) => state.open);
  const setOpen = useAssistantStore((state) => state.setOpen);
  const phase = useSnailMood((state) => state.phase);
  const count = useSnailMood((state) => state.count);
  const [woken, setWoken] = useState(0);
  // Asleep until something happens (a reaction, the end of some work) or it is woken.
  const moment = `${count} ${woken}`;
  const [asleepAt, setAsleepAt] = useState<string | null>(null);
  const asleep = asleepAt === moment;

  useEffect(() => {
    if (phase !== 'idle') return;
    const timer = setTimeout(() => setAsleepAt(moment), sleepAfter);
    return () => clearTimeout(timer);
  }, [phase, moment]);

  // Someone comes near (pointer or focus): a sleeping snail wakes with a start.
  const wake = () => {
    if (asleep) setWoken((times) => times + 1);
  };

  if (!projectId) return null;
  return (
    <button
      id={launcherId}
      type="button"
      className="chat-launcher"
      data-tour="assistant"
      data-open={open}
      aria-label={t('editor.assistant.open')}
      title={t('editor.assistant.open')}
      aria-expanded={open}
      aria-controls={windowId}
      onClick={() => {
        if (!open && useEditorStore.getState().page?.root.children.length === 0) {
          useAssistantStore.getState().setSiteMode(true);
        }
        setOpen(!open);
      }}
      onPointerEnter={wake}
      onFocus={wake}
    >
      <LauncherSnail asleep={asleep} woken={woken} />
    </button>
  );
}

/**
 * The assistant (A18): a chat in place of the sections beside the site, as wide as their strip.
 * People ask for a change in words, the answer streams in, and proposed changes show in the
 * preview and as a list in words, to accept as one undo step or discard. The conversation stays
 * while the chat is closed; Escape closes it and focus goes back to the button. The editor works
 * the same without it (offline, or when the assistant is down).
 */
export function AssistantWindow() {
  const { t } = useTranslation();
  const projectId = useEditorStore((state) => state.projectId);
  const open = useAssistantStore((state) => state.open);
  const setOpen = useAssistantStore((state) => state.setOpen);
  const windowRef = useRef<HTMLElement>(null);
  const titleId = useId();

  const close = () => {
    // The sections and their button come back first, so focus has somewhere to go.
    flushSync(() => setOpen(false));
    document.getElementById(launcherId)?.focus();
  };

  // Opened: the message field takes focus, and the snail waves hello.
  useEffect(() => {
    if (!open) return;
    windowRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    useSnailMood.getState().react({ play: ['wave'] });
  }, [open]);

  // Escape in the chat closes it, back to the button.
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || !windowRef.current?.contains(event.target as Node)) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      const preferences = windowRef.current?.querySelector<HTMLDetailsElement>(
        '.assistant-voice__settings[open]',
      );
      if (preferences) {
        preferences.open = false;
        preferences.querySelector('summary')?.focus();
        return;
      }
      onEscape();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!projectId) return null;
  return (
    <section
      ref={windowRef}
      id={windowId}
      className="chat-window"
      aria-labelledby={titleId}
      hidden={!open}
    >
      <header className="chat-window__head">
        <MoodSnail className="chat-window__avatar" />
        <div className="chat-window__titles">
          <h2 id={titleId} className="chat-window__title">
            {t('editor.assistant.name')}
          </h2>
          <p className="chat-window__tagline">{t('editor.assistant.tagline')}</p>
        </div>
        <button
          type="button"
          className="chat-window__close"
          aria-label={t('editor.assistant.close')}
          title={t('editor.assistant.close')}
          onClick={close}
        >
          <X className="icon" aria-hidden="true" />
        </button>
      </header>
      <AssistantChat key={projectId} projectId={projectId} />
    </section>
  );
}
