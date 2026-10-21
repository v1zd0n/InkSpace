import '@fontsource-variable/onest/index.css';

import {
  Accessibility,
  ArrowDown,
  ArrowRight,
  AudioLines,
  Check,
  Contrast,
  Hand,
  Keyboard,
  ListChecks,
  MessageCircle,
  Pause,
  PenLine,
  Play,
  Rocket,
  ScanSearch,
  Shapes,
  Sparkles,
} from 'lucide-react';
import { type CSSProperties, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { SketchSymbol, sketchSymbols } from '../components/SketchSymbol';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { FeatureBento } from './FeatureBento';
import { HeroScene } from './HeroScene';
import { LandingFilm } from './LandingFilm';
import { LandingMotionProvider, useLandingMotion } from './motion';
import { usePointerEffects } from './pointerEffects';
import { ScrollStory } from './ScrollStory';
import { SketchPlayground } from './SketchPlayground';

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/** The two ways in: create an account and log in, or, when logged in, the projects. */
function StartActions({ large = false }: { large?: boolean }) {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const size = large ? ' button--large' : '';

  if (user) {
    return (
      <div className="landing-actions">
        <Link
          to={paths.projects}
          viewTransition
          className={`button button--primary${size}`}
          data-magnetic
        >
          {t('landing.actions.projects')}
          <ArrowRight className="icon" aria-hidden="true" />
        </Link>
      </div>
    );
  }
  return (
    <div className="landing-actions">
      <Link
        to={paths.register}
        viewTransition
        className={`button button--primary${size}`}
        data-magnetic
      >
        {t('landing.actions.register')}
        <ArrowRight className="icon" aria-hidden="true" />
      </Link>
      <Link to={paths.login} viewTransition className={`button${size}`} data-magnetic>
        {t('landing.actions.login')}
      </Link>
    </div>
  );
}

type SectionName = 'film' | 'how' | 'playground' | 'features' | 'ways' | 'legend' | 'access';

function SectionHeader({ id, name }: { id: string; name: SectionName }) {
  const { t } = useTranslation();
  return (
    <div className="landing-section__header">
      <p className="eyebrow">{t(`landing.${name}.eyebrow`)}</p>
      <h2 id={id} className="landing-section__title">
        {t(`landing.${name}.title`)}
      </h2>
      <p className="landing-section__lead">{t(`landing.${name}.lead`)}</p>
    </div>
  );
}

/** "Спри анимациите": stops everything that moves on the page (WCAG 2.2.2). */
function MotionToggle() {
  const { t } = useTranslation();
  const { reduced, paused, setPaused } = useLandingMotion();
  // With less motion asked for, nothing moves, so there is nothing to stop.
  if (reduced) return null;
  return (
    <button type="button" className="landing-motion-toggle" onClick={() => setPaused(!paused)}>
      {paused ? (
        <Play className="icon" aria-hidden="true" />
      ) : (
        <Pause className="icon" aria-hidden="true" />
      )}
      {t(paused ? 'landing.motion.play' : 'landing.motion.pause')}
    </button>
  );
}

const steps = [
  { key: 'draw', icon: PenLine },
  { key: 'recognize', icon: ScanSearch },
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

const heroPoints = ['noCode', 'minutes', 'access'] as const;

const audiences = ['teachers', 'business', 'organisations', 'events', 'everyone'] as const;

function Landing() {
  const { t } = useTranslation();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const { still } = useLandingMotion();
  useDocumentTitle(t('landing.title'));
  usePointerEffects(rootRef, !still);

  return (
    <div ref={rootRef} className="landing" data-still={still || undefined}>
      <section className="landing-hero" aria-labelledby={id('hero')}>
        <div className="landing-hero__backdrop" aria-hidden="true">
          <span className="landing-hero__glow landing-hero__glow--one" />
          <span className="landing-hero__glow landing-hero__glow--two" />
          <span className="landing-hero__grid" />
        </div>
        <HeroScene />
        <div className="landing-hero__text">
          <p className="landing-badge">
            <Sparkles className="icon" aria-hidden="true" />
            {t('landing.hero.badge')}
          </p>
          <div id={id('hero')}>
            <PageHeading className="landing-hero__title">
              <span className="landing-hero__line">{t('landing.hero.title')}</span>{' '}
              <span className="landing-hero__line gradient-text">
                {t('landing.hero.titleAccent')}
              </span>
            </PageHeading>
          </div>
          <p className="landing-hero__lead">{t('landing.hero.lead')}</p>
          <StartActions large />
          <ul className="landing-hero__points">
            {heroPoints.map((key, index) => (
              <li key={key} style={order(index)}>
                <Check className="icon" aria-hidden="true" />
                {t(`landing.hero.points.${key}`)}
              </li>
            ))}
          </ul>
          <div className="landing-hero__tools">
            <a href={`#${id('film')}`} className="landing-hero__next">
              <ArrowDown className="icon" aria-hidden="true" />
              {t('landing.hero.next')}
            </a>
            <MotionToggle />
          </div>
        </div>
      </section>

      <section className="landing-film-section" aria-labelledby={id('film')}>
        <div className="landing-film-section__inner">
          <SectionHeader id={id('film')} name="film" />
          <LandingFilm labelledBy={id('film')} />
        </div>
      </section>

      <section className="landing-section landing-story-section" aria-labelledby={id('how')}>
        <SectionHeader id={id('how')} name="how" />
        <ScrollStory steps={steps} />
      </section>

      <section
        className="landing-section landing-section--tinted landing-playground-section"
        aria-labelledby={id('playground')}
      >
        <div className="landing-section__inner reveal">
          <SectionHeader id={id('playground')} name="playground" />
          <SketchPlayground />
        </div>
      </section>

      <section className="landing-section" aria-labelledby={id('features')}>
        <div className="reveal">
          <SectionHeader id={id('features')} name="features" />
        </div>
        <FeatureBento />
      </section>

      <section className="landing-section landing-section--tinted" aria-labelledby={id('ways')}>
        <div className="landing-section__inner reveal">
          <SectionHeader id={id('ways')} name="ways" />
          <ul className="landing-ways">
            {ways.map(({ key, icon: Icon }, index) => (
              <li
                key={key}
                className="landing-card landing-way"
                style={order(index)}
                data-spotlight
              >
                <span className="landing-card__icon landing-card__icon--brand">
                  <Icon className="icon" aria-hidden="true" />
                </span>
                <h3 className="landing-card__title">{t(`landing.ways.${key}.title`)}</h3>
                <p className="landing-card__text">{t(`landing.ways.${key}.text`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-section reveal" aria-labelledby={id('legend')}>
        <SectionHeader id={id('legend')} name="legend" />
        <ul className="landing-legend">
          {sketchSymbols.map((kind, index) => (
            <li key={kind} className="landing-legend__item" style={order(index)} data-spotlight>
              <SketchSymbol kind={kind} />
              <span className="landing-legend__name">{t(`landing.legend.items.${kind}.name`)}</span>
              <span className="landing-legend__how">{t(`landing.legend.items.${kind}.how`)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section landing-section--dark" aria-labelledby={id('access')}>
        <div className="landing-section__inner reveal">
          <SectionHeader id={id('access')} name="access" />
          <ul className="landing-access">
            {accessFeatures.map(({ key, icon: Icon }, index) => (
              <li key={key} style={order(index)}>
                <span className="landing-access__icon">
                  <Icon className="icon" aria-hidden="true" />
                </span>
                {t(`landing.access.items.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-section landing-who-section" aria-labelledby={id('who')}>
        <div className="landing-section__header">
          <h2 id={id('who')} className="landing-section__title">
            {t('landing.who.title')}
          </h2>
        </div>
        <div className="landing-marquee">
          <ul className="landing-marquee__track">
            {audiences.map((key) => (
              <li key={key}>{t(`landing.who.items.${key}`)}</li>
            ))}
          </ul>
          {/* The same names again, so the band runs on without a gap (not read twice). */}
          <ul className="landing-marquee__track" aria-hidden="true">
            {audiences.map((key) => (
              <li key={key}>{t(`landing.who.items.${key}`)}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-cta reveal" aria-labelledby={id('cta')}>
        <span className="landing-cta__halo" aria-hidden="true" />
        <h2 id={id('cta')} className="landing-cta__title">
          {t('landing.cta.title')}
        </h2>
        <p className="landing-cta__text">{t('landing.cta.text')}</p>
        <StartActions large />
      </section>

      <footer className="landing-footer">
        <p>{t('landing.footer.licence')}</p>
        <p>
          <Link to={paths.accessibility}>{t('statement.link')}</Link>
        </p>
        <p>{t('landing.footer.copyright')}</p>
      </footer>
    </div>
  );
}

/**
 * The start page: what Sketch Site Builder is and how it works, with the way in (create an
 * account or log in). A 3D scene and a film under the title, the steps told as the page scrolls,
 * a sheet to try drawing on with the studio's own recognizer, and tiles with everything it does.
 * Everything that moves stops for people who asked for less motion, and with "Спри анимациите".
 */
export function LandingPage() {
  return (
    <LandingMotionProvider>
      <Landing />
    </LandingMotionProvider>
  );
}
