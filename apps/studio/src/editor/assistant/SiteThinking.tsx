import { fontById } from '@ssb/blocks';
import { Check } from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { previewFontCss } from '../preview/previewFonts';
import { useAssistantStore } from './assistantStore';
import { type SiteProgress, sitePhases } from './siteParts';

/** Which of the snail's steps are done, which is now and which are still to come. */
export function stepStates(
  phase: SiteProgress['phase'],
): { phase: SiteProgress['phase']; state: 'done' | 'now' | 'next' }[] {
  const now = sitePhases.indexOf(phase);
  return sitePhases.map((name, index) => ({
    phase: name,
    state: index < now ? 'done' : index === now ? 'now' : 'next',
  }));
}

/**
 * How the snail thinks while it makes a site: its steps and, as soon as it has an idea, the world
 * of the site, its colours dripping in and its letters. For the eyes only: where the snail is
 * stands in words in the status of the chat, and all of it comes again in the card of the site.
 */
export function SiteThinking() {
  const { t } = useTranslation();
  const progress = useAssistantStore((state) => state.siteProgress);
  const concept = useAssistantStore((state) => state.siteConcept);
  const fonts = concept?.tokens.fonts;
  const ids = [fonts?.heading, fonts?.body].filter((id): id is string => Boolean(id)).join(' ');
  const [css, setCss] = useState('');
  useEffect(() => {
    if (!ids) return;
    let current = true;
    void previewFontCss(ids.split(' '))
      .then((text) => {
        if (current) setCss(text);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [ids]);
  if (!progress) return null;
  return (
    <div aria-hidden="true" className="site-thinking">
      {css && <style>{css}</style>}
      <ol className="site-thinking__steps">
        {stepStates(progress.phase).map(({ phase, state }) => (
          <li key={phase} className="site-thinking__step" data-state={state}>
            <span className="site-thinking__mark">
              {state === 'done' && <Check className="icon" size={14} />}
            </span>
            {t(`editor.assistant.site.steps.${phase}`)}
          </li>
        ))}
      </ol>
      {concept && (
        <>
          <p className="site-thinking__world">{concept.world.name}</p>
          <p className="site-thinking__idea">{concept.world.idea}</p>
          <span className="site-thinking__colours">
            {Object.values(concept.tokens.colors ?? {}).map((colour, index) => (
              <span
                key={colour}
                style={{ backgroundColor: colour, '--i': index } as CSSProperties}
              />
            ))}
          </span>
          {fonts?.heading && fonts.body && (
            <p className="site-thinking__letters">
              <span style={{ fontFamily: fontById(fonts.heading).family }}>{concept.name}</span>
              <small style={{ fontFamily: fontById(fonts.body).family }}>
                {t('editor.assistant.site.letters')}
              </small>
            </p>
          )}
        </>
      )}
    </div>
  );
}
