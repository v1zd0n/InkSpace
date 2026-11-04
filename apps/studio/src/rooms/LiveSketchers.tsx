import { useTranslation } from 'react-i18next';

import { useRoom } from './roomSession';
import type { Sketcher } from './sketchSync';

/**
 * What the others of the room draw right now, over the sheet: their stroke so far in their
 * colour, and their pointer with their name beside it (never the colour alone). It is only a
 * picture – the people of the room say in words who is sketching, and the finished strokes are
 * in the sketch's description.
 */
export function LiveSketchers({
  sketchers,
  scale,
  width,
  height,
}: {
  sketchers: Readonly<Record<string, Sketcher>>;
  scale: number;
  width: number;
  height: number;
}) {
  const { t } = useTranslation();
  const members = useRoom((state) => state.room?.members);
  const entries = Object.entries(sketchers);
  if (!members || entries.length === 0) return null;
  const person = (id: string) => members.find((member) => member.id === id);

  return (
    <div className="live-sketchers" aria-hidden="true">
      <svg
        className="live-sketchers__strokes"
        width={width * scale}
        height={height * scale}
        viewBox={`0 0 ${width} ${height}`}
      >
        {entries.map(([id, sketcher]) =>
          sketcher.stroke ? (
            <polyline
              key={id}
              points={sketcher.stroke.points.map(([x, y]) => `${x},${y}`).join(' ')}
              fill="none"
              stroke={person(id)?.color ?? '#2a2522'}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : null,
        )}
      </svg>
      {entries.map(([id, sketcher]) =>
        sketcher.cursor ? (
          <span
            key={id}
            className="live-sketcher"
            style={{
              left: `${sketcher.cursor.x * scale}px`,
              top: `${sketcher.cursor.y * scale}px`,
              borderColor: person(id)?.color,
            }}
          >
            {person(id)?.displayName ?? t('rooms.someone')}
          </span>
        ) : null,
      )}
    </div>
  );
}
