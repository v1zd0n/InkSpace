import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { ensureSession } from '../session/session';
import { useSessionStore } from '../session/sessionStore';
import { joinRoom, RoomsFailure, type RoomsProblem } from '../supabase/rooms';
import { Tabs } from '../components/Tabs';
import { GuestPaint } from './GuestPaint';
import { GuestSketch } from './GuestSketch';
import { useRoom } from './roomSession';
import { TogetherPanel } from './TogetherPanel';

/**
 * What a guest draws: the sketch or the painting over the owner's page (only the open one is
 * there, so the others see which one they are on).
 */
function RoomSurfaces() {
  const { t } = useTranslation();
  const [open, setOpen] = useState('sketch');
  const labelId = useId();
  return (
    <>
      <h2 id={labelId} className="visually-hidden">
        {t('rooms.page.surfaces')}
      </h2>
      <Tabs
        labelledBy={labelId}
        activeId={open}
        onActiveChange={setOpen}
        tabs={[
          {
            id: 'sketch',
            label: t('rooms.page.sketch'),
            content: open === 'sketch' && <GuestSketch />,
          },
          {
            id: 'paint',
            label: t('rooms.page.paint'),
            content: open === 'paint' && <GuestPaint />,
          },
        ]}
      />
    </>
  );
}

/** A friend's room: coming in, or why one cannot. */
export async function roomLoader({ params }: LoaderFunctionArgs) {
  await ensureSession();
  try {
    return { room: await joinRoom(params.roomId ?? ''), problem: null };
  } catch (error) {
    const problem: RoomsProblem = error instanceof RoomsFailure ? error.problem : 'unexpected';
    return { room: null, problem };
  }
}

/**
 * /rooms/:roomId: drawing in a friend's room – the sketch over their page in the middle, and
 * beside it who is here, the chat and the end. Leaving the page leaves the room.
 */
export function RoomPage() {
  const { t } = useTranslation();
  const { room, problem } = useLoaderData<typeof roomLoader>();
  const me = useSessionStore((state) => state.user?.id);
  const ended = useRoom((state) => state.phase === 'ended');
  const live = useRoom((state) => state.phase === 'live');
  useDocumentTitle(room ? room.title : t('rooms.title'));

  useEffect(() => {
    if (!room || !me) return undefined;
    void useRoom.getState().enter(room, me);
    return () => {
      void useRoom.getState().leave();
    };
  }, [room, me]);

  if (!room) {
    return (
      <div className="room-page">
        <PageHeading>{t('rooms.title')}</PageHeading>
        <p role="alert" className="form-alert">
          {t(`rooms.problems.${problem ?? 'unexpected'}`)}
        </p>
        <p>
          <Link to={paths.friends}>{t('notifications.toFriends')}</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="room-page">
      <div className="room-page__head">
        <PageHeading>{room.title}</PageHeading>
        <p className="room-page__host">{t('rooms.page.host', { name: room.owner.displayName })}</p>
      </div>
      <div className="room-page__body">
        <div className="room-page__drawing">
          {ended ? (
            <p>
              <Link to={paths.friends}>{t('notifications.toFriends')}</Link>
            </p>
          ) : live ? (
            <RoomSurfaces />
          ) : (
            <p className="together-note">{t('rooms.connecting')}</p>
          )}
        </div>
        <aside className="room-page__side">
          <TogetherPanel />
        </aside>
      </div>
    </div>
  );
}
