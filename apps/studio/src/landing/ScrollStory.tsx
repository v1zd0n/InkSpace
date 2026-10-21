import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type StoryStep = 'draw' | 'recognize' | 'publish';

/**
 * The step a reader is at: the last one whose top has passed the middle of the screen (the
 * first one before any has).
 */
export function currentStep(tops: readonly number[], middle: number): number {
  let current = 0;
  tops.forEach((top, index) => {
    if (top <= middle) current = index;
  });
  return current;
}

/** The picture next to the steps: the sketch, what is recognized in it, the site it becomes. */
function StoryArt({ step }: { step: number }) {
  const { t } = useTranslation();
  // Beside each box (inside the wide picture), never over the drawn lines.
  const labels = [
    { x: 276, y: 41, text: t('landing.story.labels.heading') },
    { x: 282, y: 80, text: t('landing.story.labels.image') },
    { x: 318, y: 266, text: t('landing.story.labels.text') },
    { x: 212, y: 347, text: t('landing.story.labels.button') },
  ];
  return (
    <svg className="story-art" viewBox="0 0 400 420" data-step={step} focusable="false">
      <defs>
        <linearGradient id="story-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a5a" />
          <stop offset="0.5" stopColor="#ffa95a" />
          <stop offset="1" stopColor="#ffd45a" />
        </linearGradient>
        <linearGradient id="story-photo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe7dc" />
          <stop offset="1" stopColor="#ffb199" />
        </linearGradient>
      </defs>
      <rect className="story-art__paper" x="10" y="10" width="380" height="400" rx="20" />

      {/* 1. The sketch, drawn line by line. */}
      <g className="story-art__ink">
        <path pathLength={1} d="M40 52 C100 47 170 56 250 49" />
        <path
          pathLength={1}
          d="M40 84 L360 83 L361 226 L41 228 Z M46 90 L354 222 M354 89 L47 222"
        />
        <path
          pathLength={1}
          d="M40 266 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 M40 294 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9 l14 -9 l14 9"
        />
        <path pathLength={1} d="M42 330 L190 329 L191 382 L41 384 Z" />
      </g>

      {/* 2. What the studio recognized, named. */}
      <g className="story-art__found">
        <rect x="30" y="38" width="236" height="26" rx="6" />
        <rect x="30" y="74" width="342" height="164" rx="8" />
        <rect x="30" y="248" width="282" height="56" rx="8" />
        <rect x="30" y="320" width="172" height="74" rx="8" />
        {labels.map((label) => (
          <g key={label.text} transform={`translate(${label.x} ${label.y})`}>
            <rect
              className="story-art__tag"
              width={label.text.length * 7.4 + 16}
              height="20"
              rx="10"
            />
            <text x="8" y="14">
              {label.text}
            </text>
          </g>
        ))}
      </g>

      {/* 3. The site it becomes. */}
      <g className="story-art__site">
        <rect x="10" y="10" width="380" height="400" rx="20" fill="#ffffff" />
        <rect x="10" y="10" width="380" height="44" rx="20" fill="#fff4ee" />
        <circle cx="38" cy="32" r="9" fill="url(#story-brand)" />
        <rect x="56" y="27" width="64" height="10" rx="5" fill="#29201b" />
        <rect x="318" y="24" width="52" height="16" rx="8" fill="#ffd0bc" />
        <rect x="36" y="72" width="210" height="18" rx="9" fill="#29201b" />
        <rect x="36" y="104" width="328" height="128" rx="12" fill="url(#story-photo)" />
        <circle cx="320" cy="134" r="14" fill="#ffd45a" />
        <path
          d="M36 210 C92 178 140 194 190 206 S300 182 364 198 V220 Q364 232 352 232 H48 Q36 232 36 220 Z"
          fill="#ff8b5a"
        />
        <rect x="36" y="252" width="320" height="9" rx="4.5" fill="#e6dbd2" />
        <rect x="36" y="270" width="290" height="9" rx="4.5" fill="#e6dbd2" />
        <rect x="36" y="288" width="240" height="9" rx="4.5" fill="#e6dbd2" />
        <rect x="36" y="320" width="150" height="46" rx="12" fill="url(#story-brand)" />
        <rect x="64" y="338" width="94" height="10" rx="5" fill="#29201b" />
      </g>
    </svg>
  );
}

/**
 * "От скица до сайт в три стъпки", the way product pages tell a story: the steps are ordinary
 * text, one under the other, and the picture beside them stays in view and follows the step being
 * read – the sketch is drawn, then recognized, then becomes a site. The picture is decoration (the
 * steps say it all); with less motion it simply changes.
 */
export function ScrollStory({ steps }: { steps: readonly { key: StoryStep; icon: LucideIcon }[] }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const itemsRef = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const tops = itemsRef.current.map((item) => item?.getBoundingClientRect().top ?? Infinity);
      setStep(currentStep(tops, window.innerHeight * 0.55));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div className="story">
      <ol className="story__steps">
        {steps.map(({ key, icon: Icon }, index) => (
          <li
            key={key}
            ref={(item) => {
              itemsRef.current[index] = item;
            }}
            className={`story__step${index === step ? ' story__step--current' : ''}`}
          >
            <span className="story__number" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="story__icon">
              <Icon className="icon" aria-hidden="true" />
            </span>
            <h3 className="story__title">{t(`landing.how.steps.${key}.title`)}</h3>
            <p className="story__text">{t(`landing.how.steps.${key}.text`)}</p>
          </li>
        ))}
      </ol>
      <div className="story__stage" aria-hidden="true">
        <StoryArt step={step} />
      </div>
    </div>
  );
}
