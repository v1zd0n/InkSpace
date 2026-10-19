import {
  Accessibility,
  ArrowRight,
  AudioLines,
  Check,
  Contrast,
  Hand,
  Keyboard,
  ListChecks,
  MessageCircle,
  PenLine,
  Rocket,
  ScanSearch,
  Shapes,
  Sparkles,
} from 'lucide-react';
import { type CSSProperties, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { SketchSymbol, sketchSymbols } from '../components/SketchSymbol';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { HeroDemo } from './HeroDemo';

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/** The two ways in: create an account and log in, or, when logged in, the projects. */
function StartActions({ large = false }: { large?: boolean }) {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const size = large ? ' button--large' : '';

  if (user) {
    return (
      <div className="landing-actions">
        <Link to={paths.projects} className={`button button--primary${size}`}>
          {t('landing.actions.projects')}
          <ArrowRight className="icon" aria-hidden="true" />
        </Link>
      </div>
    );
  }
  return (
    <div className="landing-actions">
      <Link to={paths.register} className={`button button--primary${size}`}>
        {t('landing.actions.register')}
        <ArrowRight className="icon" aria-hidden="true" />
      </Link>
      <Link to={paths.login} className={`button${size}`}>
        {t('landing.actions.login')}
      </Link>
    </div>
  );
}

function SectionHeader({ id, name }: { id: string; name: 'how' | 'ways' | 'legend' | 'access' }) {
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

/**
 * The start page: what Sketch Site Builder is and how it works, with the way in (create an
 * account or log in). Everyone can open it; logged-in people get a link to their projects.
 */
export function LandingPage() {
  const { t } = useTranslation();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  useDocumentTitle(t('landing.title'));

  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby={id('hero')}>
        <div className="landing-hero__text enter">
          <p className="landing-badge">
            <Sparkles className="icon" aria-hidden="true" />
            {t('landing.hero.badge')}
          </p>
          <div id={id('hero')}>
            <PageHeading className="landing-hero__title">
              {t('landing.hero.title')}{' '}
              <span className="gradient-text">{t('landing.hero.titleAccent')}</span>
            </PageHeading>
          </div>
          <p className="landing-hero__lead">{t('landing.hero.lead')}</p>
          <StartActions large />
          <ul className="landing-hero__points">
            {heroPoints.map((key) => (
              <li key={key}>
                <Check className="icon" aria-hidden="true" />
                {t(`landing.hero.points.${key}`)}
              </li>
            ))}
          </ul>
        </div>
        <HeroDemo />
      </section>

      <section className="landing-section reveal" aria-labelledby={id('how')}>
        <SectionHeader id={id('how')} name="how" />
        <ol className="landing-steps">
          {steps.map(({ key, icon: Icon }, index) => (
            <li key={key} className="landing-card landing-step" style={order(index)}>
              <span className="landing-card__icon">
                <Icon className="icon" aria-hidden="true" />
              </span>
              <h3 className="landing-card__title">{t(`landing.how.steps.${key}.title`)}</h3>
              <p className="landing-card__text">{t(`landing.how.steps.${key}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section landing-section--tinted" aria-labelledby={id('ways')}>
        <div className="landing-section__inner reveal">
          <SectionHeader id={id('ways')} name="ways" />
          <ul className="landing-ways">
            {ways.map(({ key, icon: Icon }, index) => (
              <li key={key} className="landing-card landing-way" style={order(index)}>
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
          {sketchSymbols.map((kind) => (
            <li key={kind} className="landing-legend__item">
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
            {accessFeatures.map(({ key, icon: Icon }) => (
              <li key={key}>
                <span className="landing-access__icon">
                  <Icon className="icon" aria-hidden="true" />
                </span>
                {t(`landing.access.items.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-section reveal" aria-labelledby={id('who')}>
        <div className="landing-section__header">
          <h2 id={id('who')} className="landing-section__title">
            {t('landing.who.title')}
          </h2>
        </div>
        <ul className="landing-who">
          {audiences.map((key) => (
            <li key={key}>{t(`landing.who.items.${key}`)}</li>
          ))}
        </ul>
      </section>

      <section className="landing-cta reveal" aria-labelledby={id('cta')}>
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
