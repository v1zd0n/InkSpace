import { announce } from '@ssb/a11y';
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { lessMotion } from '../../art/snail/motion';
import { Snail } from '../../art/snail/Snail';
import { useBuildShow } from './buildShowFrames';

/** How long people are shown around a finished site. */
export const tourMs = 7000;

export interface Drop {
  x: number;
  y: number;
  size: number;
  delay: number;
  tone: 'primary' | 'accent' | 'secondary';
}

/** Where the drops of ink fly to: around the snail, the same every time. */
export function drops(count = 26): Drop[] {
  return Array.from({ length: count }, (_, index) => {
    // The golden angle spreads them evenly, whatever their number.
    const angle = index * 2.39996;
    const reach = 90 + ((index * 53) % 190);
    return {
      x: Math.round(Math.cos(angle) * reach),
      y: Math.round(Math.sin(angle) * reach * 0.8 - 40),
      size: 8 + ((index * 7) % 22),
      delay: (index % 6) * 40,
      tone: (['primary', 'accent', 'secondary'] as const)[index % 3]!,
    };
  });
}

/**
 * A whole site is built: the snail hops for joy in a splash of ink in the colours of the site,
 * and people are shown around it (the preview walks down the page and back). A button ends it,
 * as do Escape and anything done in the preview. Nothing of it is needed: the end is also said.
 */
export function BuildFinale() {
  const { t } = useTranslation();
  const finale = useBuildShow((state) => state.finale);
  const splash = useMemo(() => drops(), []);
  useEffect(() => {
    if (!finale) return;
    if (lessMotion()) {
      useBuildShow.getState().endFinale();
      return;
    }
    const timer = setTimeout(() => useBuildShow.getState().endFinale(), tourMs + 400);
    return () => clearTimeout(timer);
  }, [finale]);
  if (!finale || lessMotion()) return null;
  const end = () => {
    useBuildShow.getState().endFinale();
    announce(t('editor.assistant.show.tourEnded'));
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    end();
  };
  return (
    <div className="build-finale">
      <div aria-hidden="true" className="build-finale__splash">
        {splash.map((drop, index) => (
          <span
            key={index}
            className="build-finale__drop"
            data-tone={drop.tone}
            style={
              {
                '--drop-x': `${drop.x}px`,
                '--drop-y': `${drop.y}px`,
                '--drop-size': `${drop.size}px`,
                '--drop-delay': `${drop.delay}ms`,
              } as CSSProperties
            }
          />
        ))}
        <Snail play={['happy', 'idle']} className="build-finale__snail" />
      </div>
      <button
        type="button"
        className="button button--small build-finale__end"
        onKeyDown={escape}
        onClick={end}
      >
        {t('editor.assistant.show.endTour')}
      </button>
    </div>
  );
}
