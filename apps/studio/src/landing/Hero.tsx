import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { art } from './art';
import { chapterId } from './chapters';
import { CoffeeCorner } from './CoffeeCorner';
import { Lettering } from './Lettering';
import { sceneDone } from './toolScript';

/**
 * Chapter 1: the desk. The tools on it letter the name of the studio and go back to their places
 * (Lettering): the lamp turns to the name and lights it, pencils rule and sketch, a brush inks, an
 * eraser cleans up. Beside it a paper sign with the title and the way in, and around it the rest
 * of a designer's desk – a ruler with a paper plane, and a cup of coffee that is about to tip
 * over, with a rag.
 */
export function Hero({ titleId, actions }: { titleId: string; actions: ReactNode }) {
  const { t } = useTranslation();

  return (
    <section
      id={chapterId('start')}
      data-chapter
      className="hero"
      aria-labelledby={titleId}
      style={{ '--scene': `${sceneDone}s` } as CSSProperties}
    >
      <span className="hero__light" aria-hidden="true" />
      <div className="hero__inner">
        <div className="hero__sign paper">
          <img className="tape tape--left" src={art.washiCoral} alt="" />
          <img className="tape tape--right" src={art.washiGold} alt="" />
          <p className="hand hero__kicker">{t('landing.hero.kicker')}</p>
          <div id={titleId}>
            <PageHeading className="hero__title">
              <span className="hero__title-line">{t('landing.hero.titleLead')}</span>{' '}
              <span className="hero__title-line hero__title-line--accent">
                {t('landing.hero.titleTail')}
              </span>
            </PageHeading>
          </div>
          <p className="hero__lead">{t('landing.hero.lead')}</p>
          {actions}
        </div>

        <div className="hero__desk">
          <img className="prop prop--lamp" src={art.lamp} alt="" width={264} height={240} />
          <img className="prop prop--ruler" src={art.ruler} alt="" width={452} height={101} />
          <Lettering />
          <CoffeeCorner />
        </div>
      </div>
    </section>
  );
}
