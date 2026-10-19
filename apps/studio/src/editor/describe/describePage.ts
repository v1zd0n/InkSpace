import {
  type DescribeLevel,
  type DescribeWords,
  describePageSentences as describeSentences,
  excerpt,
  type IssueGroup,
  type PageDescription,
} from '@ssb/a11y';
import { checkA11y, parseMenuLinks, registry, safeUrl } from '@ssb/blocks';
import { type Block, type Breakpoint, breakpoints, findBlock, type Page, walk } from '@ssb/schema';
import type { TFunction } from 'i18next';

import { blockTypeName } from '../blockLabels';
import { blockSummary, layerLabel } from '../layers/layerRows';
import { styleValueAt } from '../properties/fieldValues';

const list = (items: readonly string[], language: string) =>
  new Intl.ListFormat(language, { type: 'conjunction' }).format(items);

const prop = (block: Block, name: string) => {
  const value = block.props[name];
  return typeof value === 'string' ? value.trim() : '';
};

/** A type's name inside a sentence: "Карта" → "карта". */
const inSentence = (name: string, language: string) =>
  name.charAt(0).toLocaleLowerCase(language) + name.slice(1);

/** Blocks that hold others (sections, columns), also while they are empty. */
const isContainer = (block: Block) =>
  (registry.get(block.type)?.allowedChildren.length ?? 0) > 0 || block.children.length > 0;

/** The views a block shows in: those where it is not hidden, set there or inherited. */
export function shownIn(block: Block): Breakpoint[] {
  return breakpoints.filter(
    (breakpoint) => styleValueAt(block.style, breakpoint, 'hidden').value !== true,
  );
}

const countKeys = {
  heading: 'editor.describe.count.heading',
  text: 'editor.describe.count.text',
  image: 'editor.describe.count.image',
  button: 'editor.describe.count.button',
  video: 'editor.describe.count.video',
  'contact-form': 'editor.describe.count.form',
  navigation: 'editor.describe.count.menu',
} as const;

/** Blocks the summary does not count: they show nothing by themselves. */
const uncounted = new Set(['spacer']);

const issueKeys = {
  'heading-order': 'editor.describe.issues.headingOrder',
  'image-alt': 'editor.describe.issues.imageAlt',
  'image-src': 'editor.describe.issues.imageSrc',
  'link-href': 'editor.describe.issues.linkHref',
  'link-text': 'editor.describe.issues.linkText',
  'text-empty': 'editor.describe.issues.textEmpty',
  'navigation-links': 'editor.describe.issues.navigationLinks',
  'video-title': 'editor.describe.issues.videoTitle',
  'video-url': 'editor.describe.issues.videoUrl',
} as const;

/** The words of the description in the studio's language, from its translations. */
export function describeWords(page: Page, language: string, t: TFunction): DescribeWords<Block> {
  /** "… (показва се само на телефон)" when a block does not show in every view. */
  const withVisibility = (block: Block, phrase: string) => {
    const shown = shownIn(block);
    if (shown.length === breakpoints.length) return phrase;
    if (shown.length === 0) return t('editor.describe.phrases.hiddenEverywhere', { block: phrase });
    if (shown.length === 1) {
      return t('editor.describe.phrases.onlyOn', {
        block: phrase,
        device: t(`editor.describe.devices.${shown[0]!}`),
      });
    }
    const hidden = breakpoints.find((breakpoint) => !shown.includes(breakpoint))!;
    return t('editor.describe.phrases.notOn', {
      block: phrase,
      device: t(`editor.describe.devices.${hidden}`),
    });
  };

  const withCaption = (block: Block, phrase: string) => {
    const caption = prop(block, 'caption');
    return caption
      ? t('editor.describe.phrases.withCaption', { block: phrase, caption: excerpt(caption, 80) })
      : phrase;
  };

  const section = (block: Block) =>
    prop(block, 'label')
      ? t('editor.describe.phrases.section', { label: prop(block, 'label') })
      : t('editor.describe.phrases.sectionPlain');

  const button = (block: Block) => {
    const label = prop(block, 'label');
    const href = safeUrl(prop(block, 'href'));
    // The same test as the accessibility rule "link-href" of the button block.
    if (!href || href === '#') return t('editor.describe.phrases.buttonNowhere', { label });
    if (/^mailto:/i.test(href)) return t('editor.describe.phrases.buttonEmail', { label });
    if (/^tel:/i.test(href)) return t('editor.describe.phrases.buttonPhone', { label });
    if (href === '#main') return t('editor.describe.phrases.buttonTop', { label });
    if (href.startsWith('#')) {
      let target: Block | undefined;
      walk(page.root, (candidate) => {
        if (candidate.type === 'section' && prop(candidate, 'anchor') === href.slice(1)) {
          target = candidate;
        }
      });
      return target
        ? t('editor.describe.phrases.buttonSection', { label, section: section(target) })
        : t('editor.describe.phrases.buttonPlace', { label });
    }
    if (/^https?:\/\//i.test(href)) return t('editor.describe.phrases.buttonOtherSite', { label });
    return t('editor.describe.phrases.button', { label });
  };

  const phrase = (block: Block): string => {
    switch (block.type) {
      case 'heading':
        return block.props.level === 1
          ? t('editor.describe.phrases.mainHeading', { text: prop(block, 'text') })
          : t('editor.describe.phrases.heading', {
              text: prop(block, 'text'),
              level: Number(block.props.level),
            });
      case 'text':
        return prop(block, 'text')
          ? t('editor.describe.phrases.text', { text: excerpt(prop(block, 'text')) })
          : t('editor.describe.phrases.textEmpty');
      case 'image': {
        const image = !prop(block, 'src')
          ? t('editor.describe.phrases.imageMissing')
          : block.props.decorative === true
            ? t('editor.describe.phrases.imageDecorative')
            : prop(block, 'alt')
              ? t('editor.describe.phrases.image', { alt: prop(block, 'alt') })
              : t('editor.describe.phrases.imageNoAlt');
        return withCaption(block, image);
      }
      case 'button':
        return button(block);
      case 'video': {
        const video = !prop(block, 'url')
          ? t('editor.describe.phrases.videoMissing')
          : prop(block, 'title')
            ? t('editor.describe.phrases.video', { title: prop(block, 'title') })
            : t('editor.describe.phrases.videoNoTitle');
        return withCaption(block, video);
      }
      case 'contact-form':
        return t('editor.describe.phrases.form', { label: prop(block, 'submitLabel') });
      case 'navigation': {
        const links = parseMenuLinks(prop(block, 'links')).map((link) => link.label);
        if (links.length === 0) return t('editor.describe.phrases.menuEmpty');
        const brand = prop(block, 'brand');
        const values = { count: links.length, links: list(links, language), brand };
        return brand
          ? t('editor.describe.phrases.menuBrand', values)
          : t('editor.describe.phrases.menu', values);
      }
      case 'footer':
        return prop(block, 'text')
          ? t('editor.describe.phrases.footer', { text: excerpt(prop(block, 'text'), 80) })
          : t('editor.describe.phrases.footerPlain');
      case 'section':
        return section(block);
      case 'columns':
        return t('editor.describe.phrases.columns', { count: block.children.length });
      case 'spacer':
        return t('editor.describe.phrases.spacer');
      default: {
        // A block type without its own words: its name and what it shows.
        const name = inSentence(blockTypeName(block.type, language), language);
        const summary = blockSummary(block, 80);
        return summary
          ? t('editor.describe.phrases.otherWith', { name, summary })
          : t('editor.describe.phrases.other', { name });
      }
    }
  };

  const block = (item: Block) => withVisibility(item, phrase(item));

  const issue = ({ ruleId, issues }: IssueGroup): string | null => {
    const count = issues.length;
    if (ruleId === 'page-one-h1') {
      // No main heading at all is already its own sentence.
      const headings = Number(issues[0]?.params?.count ?? 0);
      return headings > 1
        ? t('editor.describe.issues.manyMainHeadings', { count: headings })
        : null;
    }
    return ruleId in issueKeys
      ? t(issueKeys[ruleId as keyof typeof issueKeys], { count })
      : t('editor.describe.issues.other', { count });
  };

  return {
    block,
    group: (item, content, position) => {
      if (item.type === 'column') {
        const column = withVisibility(item, t('editor.describe.phrases.column', { position }));
        return content.length
          ? t('editor.describe.phrases.columnContent', { column, content: list(content, language) })
          : t('editor.describe.phrases.columnEmpty', { column });
      }
      if (content.length === 0)
        return t('editor.describe.phrases.groupEmpty', { block: block(item) });
      if (item.type === 'columns') {
        return t('editor.describe.phrases.columnsGroup', {
          block: block(item),
          columns: content.join('; '),
        });
      }
      return t('editor.describe.phrases.group', {
        block: block(item),
        content: list(content, language),
      });
    },
    empty: (title) => t('editor.describe.empty', { title }),
    overview: (title, parts) =>
      t('editor.describe.parts', { title, count: parts.length, parts: list(parts, language) }),
    counts: (counts) => {
      const items = counts
        .filter(([type]) => !uncounted.has(type))
        .map(([type, count]) =>
          type in countKeys
            ? t(countKeys[type as keyof typeof countKeys], { count })
            : t('editor.describe.count.other', {
                count,
                name: inSentence(blockTypeName(type, language), language),
              }),
        );
      return items.length ? t('editor.describe.contains', { counts: list(items, language) }) : null;
    },
    mainHeading: (text) =>
      text === null
        ? t('editor.describe.noMainHeading')
        : t('editor.describe.mainHeading', { text }),
    issues: (groups) => {
      const items = groups.map(issue).filter((item) => item !== null);
      return items.length ? t('editor.describe.toFix', { issues: list(items, language) }) : null;
    },
    part: (position, count, part, content) => {
      const values = { position, count, part };
      if (content === null) return t('editor.describe.partOnly', values);
      if (content.length === 0) return t('editor.describe.partEmpty', values);
      if (content.length === 1)
        return t('editor.describe.partOne', { ...values, first: content[0] });
      return t('editor.describe.partMany', {
        ...values,
        first: content[0],
        rest: list(content.slice(1), language),
      });
    },
  };
}

/**
 * The page in plain words, without AI (A24): its parts, what kinds of blocks it has, its main
 * heading and what needs fixing for people with disabilities; "detailed" adds every part.
 */
export function describePageSentences(
  page: Page,
  language: string,
  t: TFunction,
  level: DescribeLevel = 'summary',
): PageDescription {
  return describeSentences(page, describeWords(page, language, t), {
    level,
    issues: checkA11y(page, registry),
    isContainer,
  });
}

/** The description as one text, for screen reader announcements and speech. */
export function describePage(
  page: Page,
  language: string,
  t: TFunction,
  level: DescribeLevel = 'summary',
): string {
  const { summary, parts } = describePageSentences(page, language, t, level);
  return [...summary, ...parts].join(' ');
}

const layerPhrase = (block: Block, language: string, t: TFunction) =>
  layerLabel(block, language, t).replace(/\.$/, '');

/** Where a block is: "Заглавие, ниво 1: … Позиция 1 от 4 в „Секция: Начало“." */
export function describeBlock(page: Page, id: string, language: string, t: TFunction): string {
  const found = findBlock(page, id);
  if (!found) return t('editor.describe.nothingSelected');
  const parent = found.ancestors.at(-1);
  if (!parent) return layerPhrase(found.block, language, t);
  return t('editor.describe.block', {
    block: layerPhrase(found.block, language, t),
    position: parent.children.indexOf(found.block) + 1,
    count: parent.children.length,
    parent: parent.id === page.root.id ? t('editor.move.page') : layerPhrase(parent, language, t),
  });
}
