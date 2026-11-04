import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { art } from './art';
import { chapterId } from './chapters';
import { CoffeeCorner } from './CoffeeCorner';
import { PaintPour } from './PaintPour';
import { pourTimes } from './pour';

/**
 * Chapter 1: the desk. The outlines of the name of the studio are drawn, and a bucket of its coral
 * paint fills them (PaintPour); when the letters snap into place the things on the desk jump. Beside it a paper sign with the title and the way in, and around it the things of
 * a designer's desk – a lamp, pencils, an eraser, a sharpener, a ruler, and a cup of coffee that
 * is about to tip over, with a rag.
 */
export function Hero({ titleId, actions }: { titleId: string; actions: ReactNode }) {
  const { t } = useTranslation();

  return (
    <section id={chapterId('start')} data-chapter className="hero" aria-labelledby={titleId}>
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

        <div
          className="hero__desk"
          style={{ '--snap': `${pourTimes.snap.start}s` } as CSSProperties}
        >
          <img className="prop prop--lamp" src={art.lamp} alt="" width={264} height={240} />
          <img className="prop prop--ruler" src={art.ruler} alt="" width={452} height={101} />
          <PaintPour />
          <CoffeeCorner />
          <img
            className="prop prop--pencil-coral"
            src={art.pencilCoral}
            alt=""
            width={347}
            height={61}
          />
          <img
            className="prop prop--pencil-blue"
            src={art.pencilBlue}
            alt=""
            width={347}
            height={62}
          />
          <img className="prop prop--eraser" src={art.eraser} alt="" width={126} height={61} />
          <img
            className="prop prop--sharpener"
            src={art.sharpener}
            alt=""
            width={148}
            height={95}
          />
        </div>
      </div>
    </section>
  );
}
