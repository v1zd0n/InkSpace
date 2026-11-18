import type { Block } from '@ssb/schema';
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { presets } from '../editor/theme/themes';
import { templateIds, templates, type WizardTemplate } from '../wizard/buildSite';
import { art } from './art';
import { numbered } from './chapters';

/** The names of a template's parts, as its sections are labelled: "Начало", "Статии", … */
export function templateSections(template: WizardTemplate): string[] {
  return template.blocks.flatMap((block) => {
    const label = block.props.label;
    const part = block.type === 'section' || block.type === 'scene';
    return part && typeof label === 'string' && label ? [label] : [];
  });
}

/** The colours and corners of a template's own palette, for its little page. */
export function sheetStyle(template: WizardTemplate): CSSProperties {
  const { colors, radii } = presets[template.palette];
  return {
    '--sheet-bg': colors.background,
    '--sheet-text': colors.text,
    '--sheet-primary': colors.primary,
    '--sheet-secondary': colors.secondary,
    '--sheet-accent': colors.accent,
    '--sheet-radius': `${radii.sm}px`,
  } as CSSProperties;
}

/** One block of the template as a flat shape: bars for text, a field for a picture, a button. */
function SheetBlock({ block }: { block: Block }): ReactNode {
  // A new site has the drawing at the top; the photo takes its place only when one is given.
  if (block.id === 'photo') return null;
  const children = block.children.map((child) => <SheetBlock key={child.id} block={child} />);
  switch (block.type) {
    case 'navigation':
      return (
        <span className="sheet__nav">
          <span className="sheet__brand" />
          <span className="sheet__links">
            <span />
            <span />
            <span />
          </span>
        </span>
      );
    case 'section':
      return (
        <span className="sheet__section" data-tone={String(block.props.tone ?? 'plain')}>
          {children}
        </span>
      );
    case 'scene':
      // A painted opening: a band in the main colour with its plaque of words in it.
      return (
        <span className="sheet__section" data-tone="brand">
          {children}
        </span>
      );
    case 'marquee':
      return <span className="sheet__divider" />;
    case 'columns':
      return <span className="sheet__columns">{children}</span>;
    case 'column':
      return (
        <span
          className="sheet__column"
          style={{ '--sheet-span': block.style.base?.span ?? 6 } as CSSProperties}
        >
          {children}
        </span>
      );
    case 'card':
      return <span className="sheet__card">{children}</span>;
    case 'feature':
      return (
        <span className="sheet__feature">
          <span className="sheet__feature-icon" />
          <span className="sheet__heading" />
          <span className="sheet__text">
            <span />
            <span />
          </span>
        </span>
      );
    case 'quote':
      return (
        <span className="sheet__quote">
          <span className="sheet__heading" />
          <span className="sheet__text">
            <span />
            <span />
          </span>
        </span>
      );
    case 'divider':
      return <span className="sheet__divider" />;
    case 'illustration':
    case 'sticker':
      // A hand-drawn picture: a loose outline with a patch of colour beside it.
      return (
        <span className="sheet__art">
          <span className="sheet__art-patch" />
        </span>
      );
    case 'stats':
      return (
        <span className="sheet__stats">
          <span />
          <span />
          <span />
        </span>
      );
    case 'faq':
      return (
        <span className="sheet__faq">
          <span />
          <span />
          <span />
        </span>
      );
    case 'heading':
      return <span className={block.props.level === 1 ? 'sheet__title' : 'sheet__heading'} />;
    case 'text':
      return (
        <span className="sheet__text">
          <span />
          <span />
        </span>
      );
    case 'image':
    case 'video':
      return <span className="sheet__image" />;
    case 'button':
      return <span className="sheet__button" />;
    case 'contact-form':
      return (
        <span className="sheet__form">
          <span />
          <span />
          <span className="sheet__button" />
        </span>
      );
    case 'footer':
      return <span className="sheet__footer" />;
    default:
      return null;
  }
}

/**
 * The five templates of the wizard as polaroids hung on a line with clothespins, like photos
 * drying: each drawn from its own blocks, in its own palette, with its name written under it and
 * its parts in words. Nothing is invented – change a template and its picture here changes with
 * it. They sway a little on the line (not when the page should be still).
 */
export function TemplateGallery() {
  const { t } = useTranslation();
  return (
    <ul className="line" data-reveal>
      {templateIds.map((id, index) => {
        const template = templates[id];
        return (
          <li key={id} className="line__item" style={{ '--i': index } as CSSProperties}>
            <img className="line__pin" src={art.clothespin} alt="" width={73} height={262} />
            <figure className="polaroid">
              <span className="sheet" style={sheetStyle(template)} aria-hidden="true">
                <span className="sheet__page">
                  {template.blocks.map((block) => (
                    <SheetBlock key={block.id} block={block} />
                  ))}
                </span>
              </span>
              <figcaption className="polaroid__caption">
                <span className="polaroid__no" aria-hidden="true">
                  {numbered(index)}
                </span>
                <strong className="polaroid__name">{t(`wizard.purposes.${id}.title`)}</strong>
                <span className="polaroid__parts">{templateSections(template).join(' · ')}</span>
              </figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
