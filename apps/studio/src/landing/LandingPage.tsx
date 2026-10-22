import '@fontsource-variable/playfair-display/index.css';
import '@fontsource-variable/playfair-display/wght-italic.css';

import {
  Accessibility,
  ArrowRight,
  AudioLines,
  Camera,
  Contrast,
  Hand,
  Keyboard,
  ListChecks,
  MessageCircle,
  Newspaper,
  PenLine,
  Rocket,
  ScanText,
  Shapes,
  Sparkles,
} from 'lucide-react';
import { type CSSProperties, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { SketchSymbol, sketchSymbols } from '../components/SketchSymbol';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { Blueprint, chapterId, numbered } from './Blueprint';
import { EngineSteps } from './EngineSteps';
import grid from './media/grid.jpg';
import studio from './media/studio.jpg';
import { useReveal } from './reveal';
import { SketchPlayground } from './SketchPlayground';
import { TemplateGallery } from './TemplateGallery';

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/** The way in: create an account and log in, or, when logged in, the projects. */
function StartActions({ large = false }: { large?: boolean }) {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const size = large ? ' button--large' : '';

  if (user) {
    return (
      <div className="ed-actions">
        <Link to={paths.projects} viewTransition className={`button button--primary${size}`}>
          {t('landing.actions.projects')}
          <ArrowRight className="icon" aria-hidden="true" />
        </Link>
      </div>
    );
  }
  return (
    <div className="ed-actions">
      <Link to={paths.register} viewTransition className={`button button--primary${size}`}>
        {t('landing.actions.register')}
        <ArrowRight className="icon" aria-hidden="true" />
      </Link>
      <Link to={paths.login} viewTransition className={`button${size}`}>
        {t('landing.actions.login')}
      </Link>
    </div>
  );
}

type SectionName =
  'how' | 'legend' | 'playground' | 'studio' | 'features' | 'ways' | 'access' | 'output';

/** A section's opening: a small kicker (with the chapter's number), the title and one sentence. */
function SectionHead({ id, name, chapter }: { id: string; name: SectionName; chapter?: number }) {
  const { t } = useTranslation();
  return (
    <div className="ed-head" data-reveal>
      <p className="ed-kicker">
        {chapter !== undefined && (
          <span className="ed-no" aria-hidden="true">
            {numbered(chapter)}
          </span>
        )}
        {t(`landing.${name}.kicker`)}
      </p>
      <h2 id={id} className="ed-head__title">
        {t(`landing.${name}.title`)}
      </h2>
      <p className="ed-head__lead">{t(`landing.${name}.lead`)}</p>
    </div>
  );
}

/** The three parts of the editor, where they are in the picture (its own pixels, 1024 × 572). */
const studioParts = [
  { key: 'layers', x: 77, y: 81 },
  { key: 'canvas', x: 269, y: 81 },
  { key: 'settings', x: 802, y: 81 },
] as const;

const features = [
  { key: 'voice', icon: AudioLines },
  { key: 'pen', icon: PenLine },
  { key: 'describe', icon: ScanText },
  { key: 'photo', icon: Camera },
  { key: 'blog', icon: Newspaper },
  { key: 'ai', icon: Sparkles },
  { key: 'publish', icon: Rocket },
] as const;

const ways = [
  { key: 'sketch', icon: PenLine },
  { key: 'wizard', icon: ListChecks },
  { key: 'assistant', icon: MessageCircle },
] as const;

const accessFeatures = [
  { key: 'keyboard', icon: Keyboard },
  { key: 'screenReader', icon: AudioLines },
  { key: 'tremor', icon: Hand },
  { key: 'shapes', icon: Shapes },
  { key: 'contrast', icon: Contrast },
  { key: 'sites', icon: Accessibility },
] as const;

const audiences = ['teachers', 'business', 'organisations', 'events', 'everyone'] as const;

/** "Фиг. 2", "Фиг. 3": the number of a figure, then what it shows. */
function Caption({ number, children }: { number: number; children: string }) {
  const { t } = useTranslation();
  return (
    <figcaption className="ed-caption">
      <span className="ed-caption__no">{t('landing.figure', { number })}</span>
      {children}
    </figcaption>
  );
}

function Landing() {
  const { t } = useTranslation();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const rootRef = useRef<HTMLDivElement>(null);
  useDocumentTitle(t('landing.title'));
  useReveal(rootRef);

  return (
    <div ref={rootRef} className="landing">
      <Blueprint titleId={id('hero')} actions={<StartActions large />} />

      {/* 02 – the grid: from the paper into the dark, how a drawing becomes a page. */}
      <div id={chapterId('grid')} className="ed-chapter">
        <section aria-labelledby={id('how')}>
          <div className="ed-band ed-band--paper">
            <div className="ed-wrap">
              <SectionHead id={id('how')} name="how" chapter={1} />
            </div>
          </div>
          <figure className="ed-band ed-band--split">
            <div className="ed-split">
              <img
                className="ed-split__image"
                src={grid}
                width={1024}
                height={572}
                alt={t('landing.how.alt')}
              />
            </div>
            <div className="ed-wrap">
              <Caption number={2}>{t('landing.how.figure')}</Caption>
            </div>
          </figure>
          <div className="ed-band ed-band--dark">
            <div className="ed-wrap">
              <EngineSteps />
            </div>
          </div>
        </section>

        <section className="ed-band ed-band--dark" aria-labelledby={id('legend')}>
          <div className="ed-wrap">
            <SectionHead id={id('legend')} name="legend" />
            <ul className="ed-legend" data-reveal>
              {sketchSymbols.map((kind, index) => (
                <li key={kind} className="ed-legend__item" style={order(index)}>
                  <SketchSymbol kind={kind} />
                  <span className="ed-legend__name">{t(`landing.legend.items.${kind}.name`)}</span>
                  <span className="ed-legend__how">{t(`landing.legend.items.${kind}.how`)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="ed-band ed-band--dark ed-playground" aria-labelledby={id('playground')}>
          <div className="ed-wrap">
            <SectionHead id={id('playground')} name="playground" />
            <SketchPlayground />
          </div>
        </section>
      </div>

      {/* 03 – the studio, in the dark of a code editor. */}
      <div id={chapterId('studio')} className="ed-chapter">
        <section className="ed-band ed-band--dark" aria-labelledby={id('studio')}>
          <div className="ed-wrap">
            <SectionHead id={id('studio')} name="studio" chapter={2} />
            <figure className="ed-figure ed-figure--studio">
              <div className="ed-figure__frame">
                <img src={studio} width={1024} height={572} alt={t('landing.studio.alt')} />
                <svg
                  className="ed-callouts"
                  viewBox="0 0 1024 572"
                  aria-hidden="true"
                  focusable="false"
                >
                  {studioParts.map((part, index) => (
                    <g
                      key={part.key}
                      className="ed-callout"
                      transform={`translate(${part.x} ${part.y})`}
                      style={order(index)}
                    >
                      <circle r="13" />
                      <text y="5" textAnchor="middle">
                        {index + 1}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
              <Caption number={3}>{t('landing.studio.figure')}</Caption>
            </figure>
            <ol className="ed-parts" data-reveal>
              {studioParts.map((part, index) => (
                <li key={part.key} className="ed-part" style={order(index)}>
                  <span className="ed-part__no" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3 className="ed-part__title">{t(`landing.studio.parts.${part.key}.title`)}</h3>
                  <p className="ed-part__text">{t(`landing.studio.parts.${part.key}.text`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="ed-band ed-band--dark" aria-labelledby={id('features')}>
          <div className="ed-wrap">
            <SectionHead id={id('features')} name="features" />
            <ul className="ed-features" data-reveal>
              {features.map(({ key, icon: Icon }, index) => (
                <li key={key} className="ed-feature" style={order(index)}>
                  <span className="ed-feature__top">
                    <span className="ed-feature__no" aria-hidden="true">
                      {numbered(index)}
                    </span>
                    <Icon className="icon ed-feature__icon" aria-hidden="true" />
                  </span>
                  <h3 className="ed-feature__title">{t(`landing.features.${key}.title`)}</h3>
                  <p className="ed-feature__text">{t(`landing.features.${key}.text`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="ed-band ed-band--dark" aria-labelledby={id('ways')}>
          <div className="ed-wrap">
            <SectionHead id={id('ways')} name="ways" />
            <ol className="ed-ways" data-reveal>
              {ways.map(({ key, icon: Icon }, index) => (
                <li key={key} className="ed-way" style={order(index)}>
                  <span className="ed-way__no" aria-hidden="true">
                    {numbered(index)}
                  </span>
                  <Icon className="icon ed-way__icon" aria-hidden="true" />
                  <h3 className="ed-way__title">{t(`landing.ways.${key}.title`)}</h3>
                  <p className="ed-way__text">{t(`landing.ways.${key}.text`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="ed-band ed-band--dark" aria-labelledby={id('access')}>
          <div className="ed-wrap ed-access-wrap">
            <SectionHead id={id('access')} name="access" />
            <div className="ed-access" data-reveal>
              <ul className="ed-access__list">
                {accessFeatures.map(({ key, icon: Icon }, index) => (
                  <li key={key} style={order(index)}>
                    <Icon className="icon" aria-hidden="true" />
                    {t(`landing.access.items.${key}`)}
                  </li>
                ))}
              </ul>
              <Link to={paths.accessibility} className="ed-link">
                {t('statement.link')}
                <ArrowRight className="icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* 04 – the output: out of the dark onto the paper again, the sites and the way in. */}
      <div id={chapterId('output')} className="ed-chapter">
        <section aria-labelledby={id('output')}>
          <div className="ed-band ed-band--dark ed-output-head">
            <div className="ed-wrap">
              <SectionHead id={id('output')} name="output" chapter={3} />
            </div>
          </div>
          <div className="ed-band ed-band--dusk">
            <div className="ed-wrap">
              <TemplateGallery />
            </div>
          </div>
        </section>

        <section className="ed-band ed-band--paper ed-who" aria-labelledby={id('who')}>
          <div className="ed-wrap">
            <h2 id={id('who')} className="ed-who__title">
              {t('landing.who.title')}
            </h2>
            <ol className="ed-who__list" data-reveal>
              {audiences.map((key, index) => (
                <li key={key} style={order(index)}>
                  <span className="ed-who__no" aria-hidden="true">
                    {numbered(index)}
                  </span>
                  {t(`landing.who.items.${key}`)}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="ed-band ed-band--paper ed-cta" aria-labelledby={id('cta')}>
          <div className="ed-wrap" data-reveal>
            <span className="ed-rule" aria-hidden="true" />
            <h2 id={id('cta')} className="ed-cta__title">
              {t('landing.cta.title')}
            </h2>
            <div className="ed-cta__end">
              <p className="ed-cta__text">{t('landing.cta.text')}</p>
              <StartActions large />
            </div>
          </div>
        </section>

        <footer className="ed-band ed-band--paper ed-footer">
          <div className="ed-wrap">
            <div className="ed-footer__inner">
              <p>{t('landing.footer.licence')}</p>
              <p>
                <Link to={paths.accessibility}>{t('statement.link')}</Link>
              </p>
              <p>{t('landing.footer.copyright')}</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

/**
 * The start page, set like an editorial: four chapters on one continuous canvas, from the paper
 * of a blueprint into the dark of the studio and back onto the paper. 01 the title and a drawn
 * page in which the studio outlines what it recognizes; 02 how a drawing becomes a page, the
 * symbols, and a sheet to try; 03 the studio and everything it does; 04 the five templates as
 * finished pages, who it is for and the way in. Motion is short and precise and only on the way
 * in; nothing moves for people who asked for less motion.
 */
export function LandingPage() {
  return <Landing />;
}
