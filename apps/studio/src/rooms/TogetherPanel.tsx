import { announce } from '@ssb/a11y';
import { Hash, Send, X } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Avatar } from '../components/Avatar';
import { type Friend, myFriends } from '../supabase/friends';
import { useSessionStore } from '../session/sessionStore';
import { RoomsFailure, type RoomsProblem } from '../supabase/rooms';
import { useRoom } from './roomSession';
import { RoomVoice } from './RoomVoice';
import { useVoice } from './voice';

/** What went wrong with a room, for its words (`rooms.problems.*`). */
const problemOf = (error: unknown): RoomsProblem =>
  error instanceof RoomsFailure ? error.problem : 'unexpected';

/** Who is in the room: their colour (with their name, never alone), whether here, what they do. */
function RoomPeople() {
  const { t } = useTranslation();
  const room = useRoom((state) => state.room);
  const me = useRoom((state) => state.me);
  const here = useRoom((state) => state.here);
  const people = useRoom((state) => state.people);
  const remove = useRoom((state) => state.remove);
  const speaking = useVoice((state) => state.speaking);
  const id = useId();
  if (!room) return null;
  const owner = room.owner.id === me;

  return (
    <section className="together-section" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('rooms.people.title')}</h3>
      <ul className="together-people">
        {room.members.map((member) => {
          const now = people[member.id];
          const present = here.includes(member.id) || member.id === me;
          const state =
            member.status === 'invited' && !present
              ? t('rooms.people.invited')
              : !present
                ? t('rooms.people.away')
                : now?.surface === 'sketch'
                  ? t('rooms.people.sketching')
                  : t('rooms.people.painting');
          return (
            <li
              key={member.id}
              className="together-person"
              data-speaking={Boolean(speaking[member.id]) || undefined}
            >
              <span
                className="together-person__colour"
                style={{ background: member.color }}
                aria-hidden="true"
              />
              <Avatar name={member.displayName} path={member.avatarPath} />
              <span className="together-person__who">
                <span className="together-person__name">
                  {member.id === me
                    ? t('rooms.people.you', { name: member.displayName })
                    : member.displayName}
                  {member.role === 'owner' && ` (${t('rooms.people.host')})`}
                </span>
                <span className="together-person__state">
                  {state}
                  {now?.voice.on &&
                    ` · ${
                      speaking[member.id]
                        ? t('rooms.voice.speaking')
                        : now.voice.muted
                          ? t('rooms.voice.mutedState')
                          : t('rooms.voice.inState')
                    }`}
                </span>
              </span>
              {owner && member.role === 'guest' && (
                <button
                  type="button"
                  className="button button--ghost"
                  aria-label={t('rooms.people.removeNamed', { name: member.displayName })}
                  onClick={() => {
                    void remove(member.id).then(
                      () => announce(t('rooms.people.removed', { name: member.displayName })),
                      (error: unknown) => announce(t(`rooms.problems.${problemOf(error)}`)),
                    );
                  }}
                >
                  {t('rooms.people.remove')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The owner invites friends: the ones online first. */
function InviteFriends() {
  const { t } = useTranslation();
  const room = useRoom((state) => state.room);
  const invite = useRoom((state) => state.invite);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  useEffect(() => {
    let current = true;
    void myFriends()
      .then((list) => {
        if (current) setFriends(list);
      })
      .catch(() => {
        if (current) setFriends([]);
      });
    return () => {
      current = false;
    };
  }, []);
  if (!room || !friends) return null;
  const inRoom = new Set(room.members.map((member) => member.id));
  const free = friends
    .filter((friend) => !inRoom.has(friend.id))
    .sort((a, b) => Number(b.online) - Number(a.online));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (chosen.length === 0) return;
    setProblem(null);
    try {
      await invite(chosen);
      const names = free
        .filter((friend) => chosen.includes(friend.id))
        .map((friend) => friend.displayName)
        .join(', ');
      announce(t('rooms.invite.sent', { names }));
      setChosen([]);
    } catch (error) {
      setProblem(t(`rooms.problems.${problemOf(error)}`));
    }
  };

  return (
    <section className="together-section" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('rooms.invite.title')}</h3>
      {free.length === 0 ? (
        <p className="together-note">
          {friends.length === 0 ? t('rooms.invite.noFriends') : t('rooms.invite.allIn')}
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <fieldset className="together-invite">
            <legend className="visually-hidden">{t('rooms.invite.choose')}</legend>
            {free.map((friend) => (
              <div key={friend.id} className="together-invite__friend">
                <label>
                  <input
                    type="checkbox"
                    checked={chosen.includes(friend.id)}
                    aria-describedby={`${id}-${friend.id}`}
                    onChange={(event) =>
                      setChosen((now) =>
                        event.target.checked
                          ? [...now, friend.id]
                          : now.filter((item) => item !== friend.id),
                      )
                    }
                  />
                  {friend.displayName}
                </label>
                <span
                  id={`${id}-${friend.id}`}
                  className={`presence presence--${friend.online ? 'on' : 'off'}`}
                >
                  {friend.online ? t('friends.list.online') : t('friends.list.offline')}
                </span>
              </div>
            ))}
          </fieldset>
          {problem && (
            <p role="alert" className="form-alert">
              {problem}
            </p>
          )}
          <button
            type="submit"
            className="button button--primary"
            aria-disabled={chosen.length === 0}
          >
            {t('rooms.invite.submit')}
          </button>
        </form>
      )}
    </section>
  );
}

/** The chat of the room: a log of messages, and a field to write. */
export function RoomChat() {
  const { t, i18n } = useTranslation();
  const room = useRoom((state) => state.room);
  const messages = useRoom((state) => state.messages);
  const say = useRoom((state) => state.say);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState(false);
  const logRef = useRef<HTMLOListElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const follow = useRef(true);
  const id = useId();
  useEffect(() => {
    const log = logRef.current;
    if (follow.current && log) log.scrollTop = log.scrollHeight;
  }, [messages]);
  if (!room) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    const form = event.currentTarget;
    try {
      follow.current = true;
      await say(body);
      if (form.contains(document.activeElement)) fieldRef.current?.focus();
      setText('');
      setProblem(false);
    } catch {
      setProblem(true);
    }
  };

  return (
    <section className="together-section together-chat" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="together-channel-title">
        <Hash className="icon" aria-hidden="true" />
        {t('rooms.chat.title')}
      </h3>
      {/* New messages are said by the room (`announce`), not read out by this list again. */}
      <ol
        ref={logRef}
        className="together-chat__log"
        aria-labelledby={`${id}-title`}
        onScroll={(event) => {
          const log = event.currentTarget;
          follow.current = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
        }}
      >
        {messages.length === 0 && <li className="together-note">{t('rooms.chat.empty')}</li>}
        {messages.map((message, index) => {
          const member = room.members.find(({ id }) => id === message.author);
          const name = member?.displayName ?? t('rooms.someone');
          const previous = messages[index - 1];
          const time = new Date(message.createdAt);
          const continued =
            previous?.author === message.author &&
            previous.kind === message.kind &&
            time.getTime() - Date.parse(previous.createdAt) < 5 * 60_000;
          return (
            <li
              key={message.id}
              className="together-chat__message"
              data-continued={continued || undefined}
            >
              {!continued && <Avatar name={name} path={member?.avatarPath ?? null} />}
              <div className="together-chat__body">
                <div className={continued ? 'visually-hidden' : 'together-chat__meta'}>
                  <strong>{name}</strong>
                  {message.kind === 'caption' && (
                    <span className="together-chat__kind">{t('rooms.chat.caption')}</span>
                  )}
                  <time dateTime={message.createdAt}>
                    {time.toLocaleTimeString(i18n.language, timeOfDay)}
                  </time>
                </div>
                <p>{message.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <form className="together-chat__form" onSubmit={(event) => void submit(event)}>
        <label htmlFor={`${id}-text`} className="visually-hidden">
          {t('rooms.chat.label')}
        </label>
        <input
          ref={fieldRef}
          id={`${id}-text`}
          className="field__input"
          value={text}
          maxLength={1000}
          autoComplete="off"
          placeholder={t('rooms.chat.placeholder')}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          className="button button--primary button--icon"
          aria-label={t('rooms.chat.send')}
          disabled={!text.trim()}
        >
          <Send className="icon" aria-hidden="true" />
        </button>
      </form>
      {problem && (
        <p role="alert" className="form-alert">
          {t('rooms.chat.failed')}
        </p>
      )}
    </section>
  );
}

const timeOfDay: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

/** Starting a room: a name for it, then friends are invited from the panel. */
function StartRoom({ title, onStart }: { title: string; onStart(title: string): Promise<void> }) {
  const { t } = useTranslation();
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await onStart(name.trim() || title);
    } catch (error) {
      setProblem(t(`rooms.problems.${problemOf(error)}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="together-start" onSubmit={(event) => void submit(event)}>
      <p>{t('rooms.start.intro')}</p>
      <label htmlFor={`${id}-name`} className="field__label">
        {t('rooms.start.name')}
      </label>
      <input
        id={`${id}-name`}
        className="field__input"
        value={name}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
      />
      {problem && (
        <p role="alert" className="form-alert">
          {problem}
        </p>
      )}
      <button type="submit" className="button button--primary" aria-disabled={busy}>
        {busy ? t('rooms.start.starting') : t('rooms.start.submit')}
      </button>
    </form>
  );
}

/**
 * "Заедно": drawing with friends – starting a room, inviting, who is in it, the chat, and the
 * end. In the editor it takes the place of the column of sections (like the assistant); in a
 * friend's room it stands beside the drawing.
 */
export function TogetherPanel({
  startTitle,
  onStart,
  onClose,
}: {
  /** The name a new room gets (only where one can be started: the owner's editor). */
  startTitle?: string;
  onStart?(title: string): Promise<void>;
  onClose?(): void;
}) {
  const { t } = useTranslation();
  const room = useRoom((state) => state.room);
  const phase = useRoom((state) => state.phase);
  const ended = useRoom((state) => state.ended);
  const me = useSessionStore((state) => state.user?.id);
  const close = useRoom((state) => state.close);
  const leave = useRoom((state) => state.leave);
  const [endProblem, setEndProblem] = useState<string | null>(null);
  const id = useId();
  const owner = room !== null && room.owner.id === me;
  const live = phase === 'live';

  const closeRoom = async () => {
    setEndProblem(null);
    try {
      await close();
    } catch (error) {
      setEndProblem(t(`rooms.problems.${problemOf(error)}`));
    }
  };

  return (
    <section className="together" aria-labelledby={`${id}-title`}>
      <header className="together__head">
        <h2 id={`${id}-title`} tabIndex={-1}>
          {room && live ? room.title : t('rooms.title')}
        </h2>
        {onClose && (
          <button
            type="button"
            className="button button--ghost button--icon"
            aria-label={t('rooms.closePanel')}
            onClick={onClose}
          >
            <X className="icon" aria-hidden="true" />
          </button>
        )}
      </header>
      {/* Coming in and the end are said by the room (`announce`); here they stay to be read. */}
      {phase === 'connecting' && <p className="together-note">{t('rooms.connecting')}</p>}
      {phase === 'ended' && ended && <p className="together-note">{t(`rooms.ended.${ended}`)}</p>}
      {!live && phase !== 'connecting' && onStart && startTitle && (
        <StartRoom title={startTitle} onStart={onStart} />
      )}
      {live && room && (
        <>
          <RoomPeople />
          <RoomVoice />
          {owner && <InviteFriends />}
          <RoomChat />
          <div className="together__end">
            {endProblem && (
              <p role="alert" className="form-alert">
                {endProblem}
              </p>
            )}
            {owner ? (
              <button
                type="button"
                className="button button--danger"
                onClick={() => void closeRoom()}
              >
                {t('rooms.end.close')}
              </button>
            ) : (
              <button type="button" className="button" onClick={() => void leave()}>
                {t('rooms.end.leave')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
