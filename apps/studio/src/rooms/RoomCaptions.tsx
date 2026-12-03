import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRoom } from './roomSession';

const captionLifetime = 5000;

export function RoomCaptions() {
  const { t } = useTranslation();
  const captions = useRoom((state) => state.captions);
  const members = useRoom((state) => state.room?.members);
  const [cutoff, setCutoff] = useState(0);
  const lines = Object.entries(captions)
    .filter(([, line]) => line.at > cutoff)
    .sort(([, a], [, b]) => a.at - b.at);
  const latest = lines.slice(-2);
  const nextExpiry = latest[0]?.[1].at;

  useEffect(() => {
    if (nextExpiry === undefined) return;
    const timer = window.setTimeout(
      () => setCutoff(Date.now() - captionLifetime),
      Math.max(0, nextExpiry + captionLifetime - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [nextExpiry]);

  if (!latest.length) return null;
  return (
    <div className="room-captions" role="group" aria-label={t('rooms.captions.title')}>
      {latest.map(([author, line]) => (
        <p key={author}>
          {t('rooms.captions.line', {
            name:
              members?.find((member) => member.id === author)?.displayName ?? t('rooms.someone'),
            text: line.text,
          })}
        </p>
      ))}
    </div>
  );
}
