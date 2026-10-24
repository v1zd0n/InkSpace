import { useChat } from '@ai-sdk/react';
import { announce } from '@ssb/a11y';
import { DefaultChatTransport } from 'ai';
import { CircleCheck, CircleSlash, RotateCcw, Send, Sparkles, Square, Undo2 } from 'lucide-react';
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { apiUrl } from '../../api/client';
import { useOnline } from '../../utils/useOnline';
import { useEditorStore } from '../editorStore';
import { useHistoryActions } from '../useHistory';
import { useAssistantStore } from './assistantStore';
import {
  type AssistantMessage,
  describeProposal,
  messageContent,
  type Proposal,
  previewProposal,
  proposalSchema,
} from './proposal';

/** Requests for beginners, sent with one click. */
export const suggestionKeys = ['biggerText', 'contactForm', 'image', 'about'] as const;

/** A proposal in words, with Accept and Discard; after Accept, Undo for just that step. */
function ProposalCard({ proposal, onDone }: { proposal: Proposal; onDone(): void }) {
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
    return page && page.id === proposal.pageId && previewProposal(page, proposal.operations)
      ? describeProposal(page, proposal.operations, i18n.language, t)
      : null;
  });
  const [stale, setStale] = useState(lines === null);

  useLayoutEffect(() => {
    if (decision === 'accepted') undoRef.current?.focus();
  }, [decision]);

  const accept = () => {
    const editor = useEditorStore.getState();
    if (!editor.page || !previewProposal(editor.page, proposal.operations)) {
      setStale(true);
      decide(proposal.id, 'discarded');
      announce(t('editor.assistant.stale'));
      return;
    }
    editor.apply(proposal.operations, t('editor.assistant.stepLabel'));
    decide(proposal.id, 'accepted', useEditorStore.getState().history.past.at(-1));
    announce(t('editor.assistant.accepted', { count: proposal.operations.length }));
  };

  const discard = () => {
    decide(proposal.id, 'discarded');
    announce(t('editor.assistant.discarded'));
    onDone();
  };

  const undoStep = () => {
    undo();
    decide(proposal.id, 'undone');
    onDone();
  };

  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="assistant-proposal" data-shown={shown}>
      <h3 id={titleId} className="assistant-proposal__title">
        {t('editor.assistant.proposalTitle', { count: proposal.operations.length })}
      </h3>
      {lines && (
        <ul className="assistant-proposal__list">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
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

function Message({
  message,
  onDone,
}: {
  message: AssistantMessage;
  /** Puts focus back in the message field after a proposal is settled. */
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const { text, proposal } = messageContent(message);
  const mine = message.role === 'user';
  return (
    <li className={`assistant-message assistant-message--${mine ? 'user' : 'assistant'}`}>
      <p className="assistant-message__who">
        {mine ? t('editor.assistant.you') : t('editor.assistant.name')}
      </p>
      {text.split(/\n+/).map((paragraph, index) => (
        <p key={index} className="assistant-message__text">
          {paragraph}
        </p>
      ))}
      {proposal && onDone && <ProposalCard proposal={proposal} onDone={onDone} />}
    </li>
  );
}

function AssistantChat({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [empty, setEmpty] = useState(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<AssistantMessage>({
        api: apiUrl(`/projects/${encodeURIComponent(projectId)}/assistant/chat`),
        credentials: 'include',
        // Look fetch up on every call, so mocks installed after start-up still see the requests.
        fetch: (input, init) => globalThis.fetch(input, init),
        // The page in the editor right now, and the language to answer in.
        body: () => {
          const { page, pageVersion } = useEditorStore.getState();
          return { pageId: page?.id, pageVersion, language: i18n.language };
        },
      }),
    [projectId, i18n],
  );
  const { messages, sendMessage, status, error, regenerate, stop, clearError } =
    useChat<AssistantMessage>({
      id: `assistant-${projectId}`,
      transport,
      dataPartSchemas: { proposal: proposalSchema },
    });
  const busy = status === 'submitted' || status === 'streaming';

  // A finished answer with a proposal shows it in the preview (until it is decided).
  const last = messages.at(-1);
  const lastProposal = last && status === 'ready' ? messageContent(last).proposal : null;
  useEffect(() => {
    if (!lastProposal) return;
    const { decisions, show } = useAssistantStore.getState();
    if (!decisions[lastProposal.id]) show(lastProposal);
  }, [lastProposal]);

  // A request from elsewhere (a voice phrase that is no command) is sent like a typed one.
  const request = useAssistantStore((state) => state.request);
  useEffect(() => {
    if (!request || busy || !online) return;
    useAssistantStore.getState().ask(null);
    void sendMessage({ text: request });
  }, [request, busy, online, sendMessage]);

  // Leaving the editor forgets the proposals; the conversation goes with the panel.
  useEffect(() => () => useAssistantStore.getState().reset(), []);

  // New words, or an answer that just finished: keep the latest message in view (the panel
  // scrolls as a whole, so there is no second scroll box to reach by keyboard).
  useLayoutEffect(() => {
    const items = scrollRef.current?.querySelectorAll('.assistant-message');
    items?.[items.length - 1]?.scrollIntoView({ block: 'nearest' });
  }, [messages, status]);

  const send = (text: string) => {
    const request = text.trim();
    if (!request) {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    setEmpty(false);
    setDraft('');
    void sendMessage({ text: request });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (online && !busy) send(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter starts a new line (as in most chats).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  // While an answer streams in, it is shown but kept out of the log, so screen readers hear the
  // whole answer once instead of every word.
  const streaming = status === 'streaming' && last?.role === 'assistant' ? last : null;
  const finished = streaming ? messages.slice(0, -1) : messages;
  const focusInput = () => inputRef.current?.focus();

  return (
    <div className="assistant" data-focus-fallback>
      <p className="assistant__intro">
        <Sparkles className="icon" aria-hidden="true" />
        {t('editor.assistant.intro')}
      </p>

      <div ref={scrollRef} className="assistant__conversation">
        {messages.length === 0 && <p className="assistant__empty">{t('editor.assistant.empty')}</p>}
        <div role="log" aria-label={t('editor.assistant.log')} className="assistant__log">
          <ol>
            {finished.map((message) => (
              <Message key={message.id} message={message} onDone={focusInput} />
            ))}
          </ol>
        </div>
        {streaming && (
          <ol aria-hidden="true" className="assistant__log assistant__log--streaming">
            <Message message={streaming} />
          </ol>
        )}
      </div>

      <p role="status" className="assistant__status">
        {busy ? t('editor.assistant.thinking') : ''}
      </p>
      {!online && (
        <p role="alert" className="assistant__problem">
          {t('editor.assistant.offline')}
        </p>
      )}
      {online && error && (
        <div role="alert" className="assistant__problem">
          <p>{t('editor.assistant.error')}</p>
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

      <ul aria-label={t('editor.assistant.suggestionsLabel')} className="assistant__suggestions">
        {suggestionKeys.map((key) => (
          <li key={key}>
            <button
              type="button"
              className="chip"
              disabled={!online || busy}
              onClick={() => send(t(`editor.assistant.suggestions.${key}`))}
            >
              {t(`editor.assistant.suggestions.${key}`)}
            </button>
          </li>
        ))}
      </ul>

      <form className="assistant__form" onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="field__label">
          {t('editor.assistant.inputLabel')}
        </label>
        <p id={`${inputId}-hint`} className="field__hint">
          {t('editor.assistant.inputHint')}
        </p>
        <textarea
          ref={inputRef}
          id={inputId}
          data-focus-fallback-target
          rows={3}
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
          <button type="submit" className="button button--primary" disabled={!online || busy}>
            <Send className="icon" aria-hidden="true" />
            {t('editor.assistant.send')}
          </button>
          {busy && (
            <button type="button" className="button" onClick={() => void stop()}>
              <Square className="icon" aria-hidden="true" />
              {t('editor.assistant.stop')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/**
 * The assistant (A18): people ask for a change in words, the answer streams in, and proposed
 * changes show in the preview and as a list in words, to accept as one undo step or discard.
 * The editor works the same without it (offline, or when the assistant is down).
 */
export function AssistantPanel() {
  const projectId = useEditorStore((state) => state.projectId);
  return projectId ? <AssistantChat key={projectId} projectId={projectId} /> : null;
}
