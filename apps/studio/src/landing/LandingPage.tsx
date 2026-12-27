import {
  Accessibility,
  ArrowRight,
  AudioLines,
  Contrast,
  Hand,
  Keyboard,
  ListChecks,
  MessageCircle,
  PenLine,
  Shapes,
} from 'lucide-react';
import { type CSSProperties, lazy, Suspense, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { usePageMeta } from '../seo/usePageMeta';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { art, pins, washi } from './art';
import { chapterId, numbered } from './chapters';
import { CorkBoard } from './CorkBoard';
import { FaqCards } from './FaqCards';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import { LandingMotionProvider, useLandingMotion } from './motion';
import { useOffscreenRest } from './offscreen';
import { PaperFlight } from './PaperPlane';
import { useReveal } from './reveal';

// The drawing playground and the template gallery bring the block renderer, the themes and the
// sketch tools. They are far below the first screen, so their code loads after the page shows.
const SketchPlayground = lazy(async () => ({
  default: (await import('./SketchPlayground')).SketchPlayground,
}));
const TemplateGallery = lazy(async () => ({
  default: (await import('./TemplateGallery')).TemplateGallery,
}));

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/** The way in: create an account and log in, or, when logged in, the projects. */
function StartActions({ large = false }: { large?: boolean }) {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);
  const size = large ? ' button--large' : '';

  if (user) {
    return (
      <div className="actions">
        <Link to={paths.projects} className={`button button--primary${size}`}>
          {t('landing.actions.projects')}
          <ArrowRight className="icon" aria-hidden="true" />
        </Link>
      </div>
    );
  }
  return (
    <div className="actions">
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

type HeadName = 'how' | 'legend' | 'playground' | 'features' | 'ways' | 'access' | 'output' | 'faq';

/**
 * A section's opening, written on the desk: a handwritten kicker between two stars, the title in
 * big round letters with a stroke drawn under it, and one sentence. `light` for the green mat.
 */
function DeskHead({
  id,
  name,
  light = false,
  level = 2,
}: {
  id: string;
  name: HeadName;
  light?: boolean;
  level?: 2 | 3;
}) {
  const { t } = useTranslation();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className={light ? 'desk-head desk-head--light' : 'desk-head'} data-reveal>
      <p className="desk-head__kicker hand">{t(`landing.${name}.kicker`)}</p>
      <Heading id={id} className="desk-head__title">
        {t(`landing.${name}.title`)}
      </Heading>
      <svg className="desk-head__stroke" viewBox="0 0 240 16" aria-hidden="true" focusable="false">
        <path d="M4 10 C60 3 120 14 236 6" pathLength={1} />
      </svg>
      <p className="desk-head__lead">{t(`landing.${name}.lead`)}</p>
    </div>
  );
}

/** A strip of washi tape across the desk between two chapters. */
function TapeBand({ tone }: { tone: 'coral' | 'gold' | 'green' | 'kraft' }) {
  return <div className={`band band--${tone}`} aria-hidden="true" />;
}

const features = [
  { key: 'voice', image: art.microphone },
  { key: 'pen', image: art.stylus },
  { key: 'describe', image: art.headphones },
  { key: 'photo', image: art.phone },
  { key: 'blog', image: art.notebook },
  { key: 'ai', image: art.robot },
  { key: 'publish', image: art.envelope },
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

const audiences = [
  { key: 'teachers', image: art.personTeacher },
  { key: 'business', image: art.personBaker },
  { key: 'organisations', image: art.personVolunteer },
  { key: 'events', image: art.personOrganiser },
  { key: 'everyone', image: art.personStudent },
] as const;

/** A push pin, and – when the red thread is tied to it – the point on its head where it is. */
function Pin({ index, tied = true }: { index: number; tied?: boolean }) {
  return (
    <>
      <img
        loading="lazy"
        className="pin"
        src={pins[index % pins.length]}
        alt=""
        width={41}
        height={71}
      />
      {tied && <span className="pin__knot" data-pin />}
    </>
  );
}

function Landing() {
  const { t } = useTranslation();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const { still } = useLandingMotion();
  usePageMeta({ title: t('landing.meta.title'), description: t('landing.meta.description') });
  useReveal(rootRef);
  useOffscreenRest(rootRef);

  return (
    <div ref={rootRef} className="atelier" data-still={still || undefined}>
      <Hero titleId={id('hero')} actions={<StartActions large />} />
      {/* Over the whole page; in the Tab order after the way in. */}
      <PaperFlight rootRef={rootRef} />

      <TapeBand tone="coral" />

      <section
        id={chapterId('how')}
        tabIndex={-1}
        data-chapter
        className="chapter"
        aria-labelledby={id('how')}
      >
        <div className="wrap">
          <HowItWorks
            head={<DeskHead id={id('how')} name="how" light />}
            legendHead={<DeskHead id={id('legend')} name="legend" light level={3} />}
          />
        </div>
      </section>

      <section
        id={chapterId('try')}
        tabIndex={-1}
        data-chapter
        className="chapter chapter--try"
        aria-labelledby={id('playground')}
      >
        <div className="wrap">
          <DeskHead id={id('playground')} name="playground" />
          <Suspense>
            <SketchPlayground />
          </Suspense>
        </div>
      </section>

      <TapeBand tone="gold" />

      <section
        id={chapterId('tools')}
        tabIndex={-1}
        data-chapter
        className="chapter"
        aria-labelledby={id('features')}
      >
        <div className="wrap">
          <DeskHead id={id('features')} name="features" />
          <ul className="tools" data-reveal>
            {features.map(({ key, image }, index) => (
              <li key={key} className="tool" style={order(index)}>
                <img loading="lazy" className="tool__object" src={image} alt="" />
                <svg
                  className="tool__string"
                  viewBox="0 0 40 56"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M20 2 C6 18 34 34 20 54" />
                </svg>
                <div className="tool__tag">
                  <h3 className="tool__title">{t(`landing.features.${key}.title`)}</h3>
                  <p className="tool__text">{t(`landing.features.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section data-chapter className="chapter chapter--ways" aria-labelledby={id('ways')}>
        <div className="wrap">
          <DeskHead id={id('ways')} name="ways" />
          <ol className="ways" data-reveal>
            {ways.map(({ key, icon: Icon }, index) => (
              <li key={key} className="way card" style={order(index)}>
                <img
                  loading="lazy"
                  className="way__tape"
                  src={washi[index]}
                  alt=""
                  width={1000}
                  height={240}
                />
                <span className="way__no" aria-hidden="true">
                  {numbered(index)}
                </span>
                <Icon className="icon way__icon" aria-hidden="true" />
                <h3 className="way__title">{t(`landing.ways.${key}.title`)}</h3>
                <p className="way__text">{t(`landing.ways.${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <TapeBand tone="green" />

      <section
        id={chapterId('everyone')}
        tabIndex={-1}
        data-chapter
        className="chapter"
        aria-labelledby={id('access')}
      >
        <div className="wrap">
          <CorkBoard className="board">
            <div className="board__head paper">
              <Pin index={0} tied={false} />
              <p className="hand board__kicker">{t('landing.access.kicker')}</p>
              <h2 id={id('access')} className="board__title">
                {t('landing.access.title')}
              </h2>
              <p className="board__lead">{t('landing.access.lead')}</p>
            </div>
            <ul className="notes">
              {accessFeatures.map(({ key, icon: Icon }, index) => (
                <li key={key} className={`note note--${index % 4}`} style={order(index)}>
                  <Pin index={index + 1} />
                  <Icon className="icon note__icon" aria-hidden="true" />
                  <p className="note__text">{t(`landing.access.items.${key}`)}</p>
                </li>
              ))}
            </ul>
            <div className="people">
              <h3 className="people__title paper">{t('landing.who.title')}</h3>
              <ul className="people__list">
                {audiences.map(({ key, image }, index) => (
                  <li key={key} className="person" style={order(index)}>
                    <Pin index={index} />
                    <img
                      loading="lazy"
                      className="person__photo"
                      src={image}
                      alt=""
                      width={208}
                      height={222}
                    />
                    <span className="person__name">{t(`landing.who.items.${key}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="board__link card">
              <Link to={paths.accessibility} className="link-arrow">
                {t('statement.link')}
                <ArrowRight className="icon" aria-hidden="true" />
              </Link>
            </p>
          </CorkBoard>
        </div>
      </section>

      <section
        id={chapterId('gallery')}
        tabIndex={-1}
        data-chapter
        className="chapter chapter--gallery"
        aria-labelledby={id('output')}
      >
        <div className="wrap">
          <div className="gallery-head">
            <DeskHead id={id('output')} name="output" />
            <div className="masterpiece">
              <img loading="lazy" src={art.monaLisa} alt="" width={379} height={404} />
              <p className="hand masterpiece__note">{t('landing.output.masterpiece')}</p>
            </div>
          </div>
          <Suspense>
            <TemplateGallery />
          </Suspense>
        </div>
      </section>

      <TapeBand tone="kraft" />

      <section
        id={chapterId('faq')}
        tabIndex={-1}
        data-chapter
        className="chapter"
        aria-labelledby={id('faq')}
      >
        <div className="wrap faq">
          <div className="faq__side">
            <DeskHead id={id('faq')} name="faq" />
            <div className="faq__desk" aria-hidden="true">
              <img
                loading="lazy"
                className="faq__catalog"
                src={art.cardCatalog}
                alt=""
                width={741}
                height={664}
              />
              <img
                loading="lazy"
                className="faq__envelope"
                src={art.envelope}
                alt=""
                width={169}
                height={158}
              />
            </div>
          </div>
          <FaqCards />
        </div>
      </section>

      <section data-chapter className="chapter finale" aria-labelledby={id('cta')}>
        <div className="wrap finale__wrap">
          <div className="finale__sheet paper" data-reveal>
            <img loading="lazy" className="tape tape--left" src={art.washiGreen} alt="" />
            <img loading="lazy" className="tape tape--right" src={art.washiCoral} alt="" />
            <h2 id={id('cta')} className="finale__title">
              {t('landing.cta.title')}
            </h2>
            <p className="finale__text">{t('landing.cta.text')}</p>
            <StartActions large />
            <div className="stamp" aria-hidden="true">
              <span className="stamp__mark">{t('landing.cta.stamp')}</span>
              <img
                loading="lazy"
                className="stamp__tool"
                src={art.stamp}
                alt=""
                width={128}
                height={119}
              />
            </div>
          </div>
          <img
            loading="lazy"
            className="finale__brush"
            src={art.paintBrush}
            alt=""
            width={492}
            height={481}
          />
          <img
            loading="lazy"
            className="finale__fine-brush"
            src={art.fineBrush}
            alt=""
            width={504}
            height={520}
          />
        </div>
      </section>

      <footer className="desk-footer">
        <div className="wrap desk-footer__inner">
          <p>{t('landing.footer.licence')}</p>
          <p>
            <Link to={paths.accessibility}>{t('statement.link')}</Link>
          </p>
          <p>
            <Link to={paths.privacy}>{t('legal.privacyLink')}</Link>
          </p>
          <p>
            <Link to={paths.terms}>{t('legal.termsLink')}</Link>
          </p>
          <p>{t('landing.footer.copyright')}</p>
        </div>
      </footer>
    </div>
  );
}

/**
 * The start page as a designer's desk you scroll along (the atelier): a sketchbook opens and a
 * pencil draws a page that becomes a site; a cutting mat shows how; a sheet to try; the tools of
 * the studio with paper tags; a cork board for accessibility and who it is for, its notes tied
 * with a red thread; the templates drying on a line; questions on index cards; and a stamp at the
 * end. A paper plane flies along as the page scrolls. Everything that moves stops for people who
 * asked for less motion, and nothing moves for more than five seconds by itself.
 */
export function LandingPage() {
  return (
    <LandingMotionProvider>
      <Landing />
    </LandingMotionProvider>
  );
}
