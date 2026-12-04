import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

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

/** The active stage and the steps leading to the site preview. */
export function SiteThinking() {
  const { t } = useTranslation();
  const progress = useAssistantStore((state) => state.siteProgress);
  if (!progress) return null;
  return (
    <div aria-hidden="true" className="site-thinking">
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
      <dl className="site-job-timing">
        <div>
          <dt>{t('editor.assistant.site.timeRemaining')}</dt>
          <dd>{t('editor.assistant.site.estimateUnknown')}</dd>
        </div>
      </dl>
    </div>
  );
}
