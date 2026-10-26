import type { Box } from '@ssb/sketch';
import { type CSSProperties, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { blockTypeName } from '../editor/blockLabels';
import type { LiveReading } from './liveReading';

const placed = (box: Box, scale: number): CSSProperties => ({
  left: `${box.x * scale}px`,
  top: `${box.y * scale}px`,
  width: `${box.width * scale}px`,
  height: `${box.height * scale}px`,
});

/**
 * What the drawing is being read as, pinned to it while it is drawn: a dashed outline of each
 * block it becomes and its name, with how sure the reading is in words. Only for the eyes: the
 * same is said by `announce()` and in the summary under the sheet.
 */
export function ReadingLabels({
  readings,
  scale,
}: {
  readings: readonly LiveReading[];
  scale: number;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="sketch-readings" aria-hidden="true">
      {readings.map((reading) => (
        <div
          key={reading.id}
          className="sketch-reading"
          data-sure={reading.sure}
          style={placed(reading.box, scale)}
        >
          <span className="sketch-reading__label">
            {blockTypeName(reading.type, i18n.language)}
            {reading.sure ? '' : '?'}
            <span className="sketch-reading__sure">
              {t(reading.sure ? 'sketch.live.sure' : 'sketch.live.maybe')}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The drawing turning into its block: an outline from where the lines were to where the block
 * now is on the site, then gone. Without motion (the system's or the studio's setting) it is
 * not shown at all.
 */
export function MorphGhost({
  from,
  to,
  scale,
  label,
  onDone,
}: {
  from: Box;
  /** Where the block is, once the site has measured it. */
  to: Box | null;
  scale: number;
  label: string;
  onDone(): void;
}) {
  const [moved, setMoved] = useState(false);
  // One frame at the lines first, so the browser has a start to move from.
  useEffect(() => {
    if (!to) return;
    const frame = requestAnimationFrame(() => setMoved(true));
    return () => cancelAnimationFrame(frame);
  }, [to]);
  // Gone a moment after it arrived, or after a while if the block is never measured.
  useEffect(() => {
    const timer = window.setTimeout(onDone, moved ? 700 : 2500);
    return () => window.clearTimeout(timer);
  }, [moved, onDone]);

  return (
    <div
      className="sketch-morph"
      data-moved={moved}
      aria-hidden="true"
      style={placed(moved && to ? to : from, scale)}
    >
      <span className="sketch-morph__label">{label}</span>
    </div>
  );
}
