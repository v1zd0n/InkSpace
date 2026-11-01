import { useTranslation } from 'react-i18next';
import { useFetcher } from 'react-router';

import { paths } from '../paths';
import type { Person, Relation } from '../supabase/friends';
import type { FriendsIntent, friendsAction } from './friendsActions';

/** A change of a friendship sent to the friends' action, without leaving the page. */
export function FriendshipButton({
  person,
  intent,
  label,
  named,
  variant = 'button',
}: {
  person: Person;
  intent: FriendsIntent;
  label: string;
  /** The label with the person's name, for screen readers (it starts with the label). */
  named: string;
  variant?: 'button' | 'primary' | 'ghost';
}) {
  // The action says what it did: this button may be gone by then (a request turns into a
  // friendship and its buttons change).
  const fetcher = useFetcher<typeof friendsAction>();
  const busy = fetcher.state !== 'idle';

  return (
    <fetcher.Form method="post" action={paths.friends} className="friend-action">
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="id" value={person.id} />
      <input type="hidden" name="username" value={person.username} />
      <input type="hidden" name="name" value={person.displayName} />
      <button
        type="submit"
        className={variant === 'button' ? 'button' : `button button--${variant}`}
        aria-label={named}
        aria-disabled={busy || undefined}
        onClick={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        {label}
      </button>
    </fetcher.Form>
  );
}

/** What the signed-in person can do with someone, by how they stand with them. */
export function RelationActions({ person, relation }: { person: Person; relation: Relation }) {
  const { t } = useTranslation();
  const name = person.displayName;
  switch (relation) {
    case 'none':
      return (
        <FriendshipButton
          person={person}
          intent="add"
          variant="primary"
          label={t('friends.actions.add')}
          named={t('friends.actions.addNamed', { name })}
        />
      );
    case 'sent':
      return (
        <>
          <span className="friend-status">{t('friends.status.sent')}</span>
          <FriendshipButton
            person={person}
            intent="cancel"
            label={t('friends.actions.cancel')}
            named={t('friends.actions.cancelNamed', { name })}
          />
        </>
      );
    case 'received':
      return (
        <>
          <FriendshipButton
            person={person}
            intent="accept"
            variant="primary"
            label={t('friends.actions.accept')}
            named={t('friends.actions.acceptNamed', { name })}
          />
          <FriendshipButton
            person={person}
            intent="decline"
            label={t('friends.actions.decline')}
            named={t('friends.actions.declineNamed', { name })}
          />
        </>
      );
    case 'friend':
      return (
        <>
          <span className="friend-status">{t('friends.status.friend')}</span>
          <FriendshipButton
            person={person}
            intent="remove"
            variant="ghost"
            label={t('friends.actions.remove')}
            named={t('friends.actions.removeNamed', { name })}
          />
        </>
      );
    case 'blocked':
      return (
        <FriendshipButton
          person={person}
          intent="unblock"
          label={t('friends.actions.unblock')}
          named={t('friends.actions.unblockNamed', { name })}
        />
      );
    default:
      return null;
  }
}
