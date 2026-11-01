import { announce } from '@ssb/a11y';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, Link, useFetcher, useLoaderData } from 'react-router';

import { Avatar } from '../components/Avatar';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import type { Person } from '../supabase/friends';
import type { friendsAction, friendsLoader } from './friendsActions';
import { FriendshipButton, RelationActions } from './RelationActions';

/** A person in a list: their picture, name (to their profile) and username. */
function PersonLine({ person, children }: { person: Person; children?: ReactNode }) {
  return (
    <li className="person-line">
      <Avatar name={person.displayName} path={person.avatarPath} />
      <span className="person-line__who">
        <Link to={paths.person(person.username)}>{person.displayName}</Link>
        <span className="person-line__username">@{person.username}</span>
      </span>
      <span className="person-line__actions">{children}</span>
    </li>
  );
}

function SearchSection() {
  const { t } = useTranslation();
  const { query, found } = useLoaderData<typeof friendsLoader>();
  const id = useId();
  // Said once a search, not again when the lists are loaded after a change.
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!found || said.current === query) return;
    said.current = query;
    announce(t('friends.find.count', { count: found.length }));
  }, [found, query, t]);

  return (
    <section className="friends-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('friends.find.title')}</h2>
      <Form method="get" role="search" className="friends-search" aria-labelledby={`${id}-title`}>
        <label htmlFor={`${id}-q`} className="field__label">
          {t('friends.find.label')}
        </label>
        <div className="friends-search__row">
          <input
            id={`${id}-q`}
            name="q"
            type="search"
            defaultValue={query}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={`${id}-hint`}
            className="field__input"
          />
          <button type="submit" className="button button--primary">
            {t('friends.find.submit')}
          </button>
        </div>
        <p id={`${id}-hint`} className="field__hint">
          {t('friends.find.hint')}
        </p>
      </Form>
      {found && (
        <>
          <p className="friends-section__note">
            {t('friends.find.count', { count: found.length })}
          </p>
          {found.length > 0 && (
            <ul className="person-list" aria-label={t('friends.find.results')}>
              {found.map((person) => (
                <PersonLine key={person.id} person={person}>
                  <RelationActions person={person} relation={person.relation} />
                </PersonLine>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function RequestsSection() {
  const { t } = useTranslation();
  const { requests } = useLoaderData<typeof friendsLoader>();
  const id = useId();
  return (
    <section className="friends-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('friends.requests.title')}</h2>
      {requests.incoming.length === 0 ? (
        <p className="friends-section__note">{t('friends.requests.none')}</p>
      ) : (
        <ul className="person-list" aria-label={t('friends.requests.incoming')}>
          {requests.incoming.map((person) => (
            <PersonLine key={person.id} person={person}>
              <RelationActions person={person} relation="received" />
            </PersonLine>
          ))}
        </ul>
      )}
      {requests.outgoing.length > 0 && (
        <>
          <h3>{t('friends.requests.outgoing')}</h3>
          <ul className="person-list" aria-label={t('friends.requests.outgoing')}>
            {requests.outgoing.map((person) => (
              <PersonLine key={person.id} person={person}>
                <RelationActions person={person} relation="sent" />
              </PersonLine>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function FriendsListSection() {
  const { t } = useTranslation();
  const { friends } = useLoaderData<typeof friendsLoader>();
  const id = useId();
  return (
    <section className="friends-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('friends.list.title', { count: friends.length })}</h2>
      {friends.length === 0 ? (
        <p className="friends-section__note">{t('friends.list.none')}</p>
      ) : (
        <ul className="person-list" aria-label={t('friends.list.label')}>
          {friends.map((friend) => (
            <PersonLine key={friend.id} person={friend}>
              <span className={`presence presence--${friend.online ? 'on' : 'off'}`}>
                {friend.online ? t('friends.list.online') : t('friends.list.offline')}
              </span>
              <FriendshipButton
                person={friend}
                intent="remove"
                variant="ghost"
                label={t('friends.actions.remove')}
                named={t('friends.actions.removeNamed', { name: friend.displayName })}
              />
            </PersonLine>
          ))}
        </ul>
      )}
    </section>
  );
}

function InviteSection() {
  const { t } = useTranslation();
  const fetcher = useFetcher<typeof friendsAction>();
  const id = useId();
  const linkRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const invite = fetcher.data?.ok ? fetcher.data.invite : undefined;
  // The action says the link is ready; the focus goes to it, to copy or read it.
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok) linkRef.current?.focus();
  }, [fetcher.state, fetcher.data]);

  const copy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      announce(t('friends.done.copied'));
    } catch {
      linkRef.current?.select();
    }
  };

  return (
    <section className="friends-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('friends.invite.title')}</h2>
      <p className="friends-section__note">{t('friends.invite.intro')}</p>
      <fetcher.Form method="post" action={paths.friends}>
        <input type="hidden" name="intent" value="invite" />
        <button type="submit" className="button">
          {invite ? t('friends.invite.again') : t('friends.invite.create')}
        </button>
      </fetcher.Form>
      {invite && (
        <div className="friends-invite">
          <label htmlFor={`${id}-link`} className="field__label">
            {t('friends.invite.link')}
          </label>
          <input
            ref={linkRef}
            id={`${id}-link`}
            readOnly
            value={invite.url}
            className="field__input"
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="friends-invite__buttons">
            <button type="button" className="button button--primary" onClick={() => void copy()}>
              {copied ? t('friends.invite.copied') : t('friends.invite.copy')}
            </button>
            {typeof navigator.share === 'function' && (
              <button
                type="button"
                className="button"
                onClick={() =>
                  void navigator
                    .share({ title: t('friends.invite.shareTitle'), url: invite.url })
                    .catch(() => undefined)
                }
              >
                {t('friends.invite.share')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** The open rooms the person is in or invited to, to go back into. */
function RoomsSection() {
  const { t } = useTranslation();
  const { rooms } = useLoaderData<typeof friendsLoader>();
  const id = useId();
  if (rooms.length === 0) return null;
  return (
    <section className="friends-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('rooms.list.title')}</h2>
      <ul className="person-list">
        {rooms.map((room) => (
          <li key={room.id} className="person-line">
            <span className="person-line__who">
              <strong>{room.title}</strong>
              <span className="person-line__username">
                {t('rooms.page.host', { name: room.owner.displayName })}
              </span>
            </span>
            <span className="person-line__actions">
              <Link className="button button--primary" to={paths.room(room.id)}>
                {t('rooms.list.enter', { title: room.title })}
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** /friends: finding people, the requests, the friends and a link to invite more. */
export function FriendsPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('friends.title'));
  return (
    <div className="friends-page">
      <PageHeading>{t('friends.title')}</PageHeading>
      <RoomsSection />
      <SearchSection />
      <RequestsSection />
      <FriendsListSection />
      <InviteSection />
    </div>
  );
}
