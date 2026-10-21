import {
  AudioLines,
  Camera,
  type LucideIcon,
  Newspaper,
  Rocket,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import handSketch from './media/hand-sketch.webp';

export const features = ['voice', 'pen', 'describe', 'photo', 'blog', 'ai', 'publish'] as const;
export type Feature = (typeof features)[number];

const icons: Record<Feature, LucideIcon> = {
  voice: AudioLines,
  pen: Sparkles,
  describe: ScanText,
  photo: Camera,
  blog: Newspaper,
  ai: Sparkles,
  publish: Rocket,
};

/** A small moving picture for each tile (decoration: the tile says it in words). */
function TileArt({ feature }: { feature: Feature }) {
  const { t } = useTranslation();
  switch (feature) {
    case 'voice':
      return (
        <span className="bento-art bento-art--voice" aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => (
            <span key={index} style={{ animationDelay: `${(index % 7) * -0.17}s` }} />
          ))}
        </span>
      );
    case 'pen':
      return (
        <img
          className="bento-art bento-art--photo"
          src={handSketch}
          alt={t('landing.features.pen.alt')}
          loading="lazy"
          decoding="async"
        />
      );
    case 'describe':
      return (
        <span className="bento-art bento-art--describe" aria-hidden="true">
          <span>{t('landing.features.describe.sample')}</span>
        </span>
      );
    case 'photo':
      return (
        <span className="bento-art bento-art--scan" aria-hidden="true">
          <span className="bento-art__paper" />
          <span className="bento-art__beam" />
        </span>
      );
    case 'blog':
      return (
        <span className="bento-art bento-art--blog" aria-hidden="true">
          <span />
          <span />
          <span />
          <span className="bento-art__caret" />
        </span>
      );
    case 'ai':
      return (
        <span className="bento-art bento-art--ai" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      );
    case 'publish':
      return (
        <span className="bento-art bento-art--publish" aria-hidden="true">
          <span className="bento-art__check" />
        </span>
      );
  }
}

/**
 * Everything the studio does, as tiles of different sizes: voice, drawing with a pen, the page
 * described in words, a photo of a paper sketch, the blog, AI that suggests and people who decide,
 * publishing. A list of headings and texts for screen readers; the pictures are decoration (the
 * photo has a description).
 */
export function FeatureBento() {
  const { t } = useTranslation();
  return (
    <ul className="bento">
      {features.map((feature) => {
        const Icon = icons[feature];
        return (
          <li key={feature} className={`bento__tile bento__tile--${feature}`} data-spotlight>
            <TileArt feature={feature} />
            <div className="bento__text">
              <span className="bento__icon">
                <Icon className="icon" aria-hidden="true" />
              </span>
              <h3 className="bento__title">{t(`landing.features.${feature}.title`)}</h3>
              <p className="bento__body">{t(`landing.features.${feature}.text`)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
