import { Bell } from 'lucide-react';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Avatar } from '../components/Avatar';
import { paths } from '../paths';
import { type AppNotification, markNotificationsRead } from '../supabase/friends';
import { notificationText, unreadCount, useInbox } from './inbox';
import { RelationActions } from './RelationActions';

/** When a notification came: a short date and time in the studio's language. */
const timeFormat: Intl.DateTimeFormatOptions = { dateStyle: 'short', timeStyle: 'short' };

function NotificationLine({ item, close }: { item: AppNotification; close(): void }) {
  const { t, i18n } = useTranslation();
  const when = new Date(item.createdAt);
  return (
    <li className={`notification${item.read ? '' : ' notification--new'}`}>
      {item.actor && <Avatar name={item.actor.displayName} path={item.actor.avatarPath} />}
      <div className="notification__body">
        <p className="notification__text">
          {!item.read && <span className="visually-hidden">{t('notifications.new')} </span>}
          {notificationText(item)}
        </p>
        <time dateTime={item.createdAt} className="notification__time">
          {when.toLocaleString(i18n.language, timeFormat)}
        </time>
        <div className="notification__actions">
          {item.kind === 'friend_request' && item.actor && (
            <RelationActions person={item.actor} relation="received" />
          )}
          {item.kind === 'room_invite' && item.roomId && (
            <Link className="button button--primary" to={paths.room(item.roomId)} onClick={close}>
              {t('notifications.joinRoom', { title: item.roomTitle ?? '' })}
            </Link>
          )}
          {item.kind === 'friend_accepted' && item.actor && (
            <Link to={paths.person(item.actor.username)}>
              {t('notifications.seeProfile', { name: item.actor.displayName })}
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * The bell: how many notifications are new (in its name, for screen readers too), and a dialog
 * with them. Opening it marks them read.
 */
export function NotificationsButton() {
  const { t } = useTranslation();
  const items = useInbox((state) => state.items);
  const unread = unreadCount(items);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  const open = () => {
    dialogRef.current?.showModal();
    if (unread > 0) {
      void markNotificationsRead()
        .then(() => useInbox.getState().refresh())
        .catch(() => undefined);
    }
  };
  const close = () => {
    dialogRef.current?.close();
    openerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        className="button button--ghost button--icon notifications-button"
        aria-haspopup="dialog"
        aria-label={
          unread > 0 ? t('notifications.buttonNew', { count: unread }) : t('notifications.button')
        }
        onClick={open}
      >
        <Bell className="icon" aria-hidden="true" />
        {unread > 0 && (
          <span className="notifications-button__count" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <dialog
        ref={dialogRef}
        className="notifications-dialog"
        aria-labelledby={`${id}-title`}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <h2 id={`${id}-title`}>{t('notifications.title')}</h2>
        {items.length === 0 ? (
          <p>{t('notifications.none')}</p>
        ) : (
          <ul className="notifications-list">
            {items.map((item) => (
              <NotificationLine key={item.id} item={item} close={close} />
            ))}
          </ul>
        )}
        <div className="notifications-dialog__end">
          <Link to={paths.friends} onClick={close}>
            {t('notifications.toFriends')}
          </Link>
          <button type="button" className="button" onClick={close}>
            {t('notifications.close')}
          </button>
        </div>
      </dialog>
    </>
  );
}
