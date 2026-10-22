import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import blueprint from './media/blueprint.jpg';

/** The four chapters of the start page, in order, with the ids the index links to. */
export const chapters = ['blueprint', 'grid', 'studio', 'output'] as const;
export type Chapter = (typeof chapters)[number];
export const chapterId = (chapter: Chapter) => `chapter-${chapter}`;

/** Two digits, as the chapters and figures are numbered: 1 → "01". */
export const numbered = (index: number) => String(index + 1).padStart(2, '0');

/**
 * The parts of the drawing the studio recognizes, in the picture's own pixels (1024 × 572), and
 * where each label stands, to the right of the drawing beyond its dimension lines.
 */
export const blueprintMarks = [
  { key: 'menu', x: 324, y: 142, width: 375, height: 26, labelY: 155 },
  { key: 'image', x: 346, y: 177, width: 331, height: 109, labelY: 231 },
  { key: 'cards', x: 346, y: 312, width: 331, height: 119, labelY: 371 },
] as const;

const labelX = 800;

/** The width of a label in the picture's pixels: monospace letters 7.2 wide, and padding. */
export const labelWidth = (text: string) => Math.round(text.length * 7.2 + 18);

/** The chapters as an index, the way a magazine lists what is inside. */
export function ChapterIndex() {
  const { t } = useTranslation();
  return (
    <nav className="ed-index" aria-label={t('landing.index.label')}>
      <ol>
        {chapters.map((chapter, index) => (
          <li key={chapter}>
            <a href={`#${chapterId(chapter)}`}>
              <span className="ed-index__no" aria-hidden="true">
                {numbered(index)}
              </span>
              {t(`landing.index.${chapter}`)}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The picture of a page drawn as a blueprint, with what the studio recognizes in it outlined. */
function BlueprintFigure() {
  const { t } = useTranslation();
  return (
    <figure className="ed-figure ed-figure--blueprint">
      <div className="ed-figure__frame">
        <img src={blueprint} width={1024} height={572} alt={t('landing.hero.alt')} />
        <svg className="ed-marks" viewBox="0 0 1024 572" aria-hidden="true" focusable="false">
          {blueprintMarks.map((mark, index) => {
            const label = t(`landing.hero.marks.${mark.key}`);
            const right = mark.x + mark.width + 6;
            return (
              <g key={mark.key} className="ed-mark" style={{ '--i': index } as CSSProperties}>
                <path
                  className="ed-mark__box"
                  pathLength={1}
                  d={`M${mark.x - 6} ${mark.y - 6} h${mark.width + 12} v${mark.height + 12} h${-(mark.width + 12)} Z`}
                />
                <path
                  className="ed-mark__leader"
                  pathLength={1}
                  d={`M${right} ${mark.labelY} H${labelX}`}
                />
                <g className="ed-mark__tag" transform={`translate(${labelX} ${mark.labelY - 10})`}>
                  <rect width={labelWidth(label)} height="20" />
                  <text x="9" y="14">
                    {label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="ed-caption">
        <span className="ed-caption__no">{t('landing.figure', { number: 1 })}</span>
        {t('landing.hero.figure')}
      </figcaption>
    </figure>
  );
}

/**
 * Chapter 01, the blueprint: the title set large like a magazine cover, what the studio does in
 * one sentence, the way in, the index of the chapters, and a page drawn as a blueprint in which
 * the studio outlines what it recognizes.
 */
export function Blueprint({ titleId, actions }: { titleId: string; actions: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section
      id={chapterId('blueprint')}
      className="ed-band ed-band--paper ed-hero"
      aria-labelledby={titleId}
    >
      <div className="ed-wrap">
        <div className="ed-masthead">
          <span className="ed-rule" aria-hidden="true" />
          <p className="ed-masthead__kicker">
            <span className="ed-no" aria-hidden="true">
              01
            </span>
            {t('landing.hero.kicker')}
          </p>
          <p className="ed-masthead__meta">{t('landing.hero.meta')}</p>
          <span className="ed-rule ed-rule--late" aria-hidden="true" />
        </div>

        <div className="ed-hero__grid">
          <div id={titleId} className="ed-hero__title-wrap">
            <PageHeading className="ed-hero__title">
              <span className="ed-line">
                <span>{t('landing.hero.titleLead')}</span>
              </span>{' '}
              <span className="ed-line">
                <em>{t('landing.hero.titleTail')}</em>
              </span>
            </PageHeading>
          </div>
          <div className="ed-hero__side">
            <p className="ed-hero__lead">{t('landing.hero.lead')}</p>
            {actions}
          </div>
          <ChapterIndex />
        </div>

        <BlueprintFigure />
      </div>
    </section>
  );
}
