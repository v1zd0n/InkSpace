import { announce } from '@ssb/a11y';
import { useEffect } from 'react';
import { create } from 'zustand';

import { i18n } from '../i18n';
import { useSessionStore } from '../session/sessionStore';
import { settings, supabase } from '../supabase/client';
import { type AppNotification, heartbeat, myNotifications } from '../supabase/friends';

interface InboxState {
  items: AppNotification[];
  loaded: boolean;
  refresh(): Promise<void>;
  reset(): void;
}

/** The signed-in person's notifications, the newest first. */
export const useInbox = create<InboxState>()((set) => ({
  items: [],
  loaded: false,
  async refresh() {
    try {
      set({ items: await myNotifications(), loaded: true });
    } catch {
      // The next look tries again.
    }
  },
  reset: () => set({ items: [], loaded: false }),
}));

export const unreadCount = (items: readonly AppNotification[]) =>
  items.filter((item) => !item.read).length;

/** A notification in words. */
export function notificationText(item: AppNotification): string {
  const name = item.actor?.displayName ?? i18n.t('notifications.someone');
  switch (item.kind) {
    case 'friend_request':
      return i18n.t('notifications.friendRequest', { name });
    case 'friend_accepted':
      return i18n.t('notifications.friendAccepted', { name });
    case 'room_invite':
      return i18n.t('notifications.roomInvite', { name });
  }
}

/**
 * Calls `onChange` when the person's notifications change: through Realtime from the project,
 * or with a quick look every few seconds at the stand-in (it has no Realtime). Returns the way
 * to stop.
 */
export function watchInbox(userId: string, onChange: () => void): () => void {
  if (settings().standIn) {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') onChange();
    }, 3000);
    return () => clearInterval(timer);
  }
  const channel = supabase()
    .channel(`inbox:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      () => onChange(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(channel);
  };
}

/** The new notifications that arrived since `before`, unread. */
export function arrived(before: readonly AppNotification[], now: readonly AppNotification[]) {
  const known = new Set(before.map((item) => item.id));
  return now.filter((item) => !item.read && !known.has(item.id));
}

/**
 * While someone is signed in: their notifications, live, with the new ones said (once, not the
 * ones that were there already), and a sign every minute that they are here (friends see them
 * online while the tab is visible).
 */
export function useInboxLive(): void {
  const userId = useSessionStore((state) => state.user?.id);
  useEffect(() => {
    if (!userId) {
      useInbox.getState().reset();
      return undefined;
    }
    const refresh = async () => {
      const before = useInbox.getState();
      await before.refresh();
      if (!before.loaded) return;
      for (const item of arrived(before.items, useInbox.getState().items)) {
        announce(notificationText(item));
      }
    };
    void refresh();
    const stopWatching = watchInbox(userId, () => void refresh());

    const beat = () => {
      if (document.visibilityState === 'visible') void heartbeat().catch(() => undefined);
    };
    beat();
    const timer = setInterval(beat, 60_000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      stopWatching();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [userId]);
}
