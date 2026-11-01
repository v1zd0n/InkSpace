import { announce } from '@ssb/a11y';
import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router';

import { useEditorStore } from '../editor/editorStore';
import { i18n } from '../i18n';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { useSessionStore } from '../session/sessionStore';
import { createRoom, joinRoom } from '../supabase/rooms';
import { sharePage, useRoom } from './roomSession';

/** The size of the painting a room shares: the open painting's, or a page's. */
function paintingSize(): { width: number; height: number } {
  const engine = usePaintBridge.getState().engine;
  return engine ? { width: engine.width, height: engine.height } : { width: 1280, height: 2000 };
}

/**
 * The owner's room in the editor: started from the panel "Заедно", kept in the address
 * (`?room=<id>`) so a reload comes back into it, and left when the project is left.
 */
export function useEditorRoom(projectId: string) {
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');
  const me = useSessionStore((state) => state.user?.id);

  useEffect(() => {
    if (!roomId || !me || useRoom.getState().room?.id === roomId) return;
    let current = true;
    void joinRoom(roomId)
      .then((room) => {
        if (current) void useRoom.getState().enter(room, me);
      })
      .catch(() => {
        if (!current) return;
        announce(i18n.t('rooms.problems.roomNotFound'));
        setParams(
          (now) => {
            now.delete('room');
            return now;
          },
          { replace: true },
        );
      });
    return () => {
      current = false;
    };
  }, [roomId, me, setParams]);

  // The guests draw over the page as it is now: every change of it is shared with them.
  useEffect(
    () =>
      useEditorStore.subscribe((state, before) => {
        if (state.page !== before.page || state.site !== before.site) {
          sharePage(state.page, state.site);
        }
      }),
    [],
  );

  // Leaving the project leaves its room (the owner can come back to it from the address).
  useEffect(
    () => () => {
      if (useRoom.getState().phase !== 'idle') void useRoom.getState().leave();
      useRoom.getState().reset();
    },
    [projectId],
  );

  /** Starts a room of this project's page and painting, and comes into it. */
  const start = useCallback(
    async (title: string) => {
      if (!me) return;
      const { page, site } = useEditorStore.getState();
      const room = await createRoom({
        title,
        projectId,
        page,
        site,
        ...paintingSize(),
      });
      await useRoom.getState().enter(room, me);
      setParams(
        (now) => {
          now.set('room', room.id);
          return now;
        },
        { replace: true },
      );
    },
    [me, projectId, setParams],
  );

  return { start };
}
