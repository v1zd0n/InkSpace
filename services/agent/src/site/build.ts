import { type BlockRegistry, checkA11y, iconIds, newBlock } from '@ssb/blocks';
import { type Block, createPage, type TokensPatch, validate, walk } from '@ssb/schema';

import { kits, type KitId } from '../art/kits.js';
import { type Direction } from './directions.js';
import { directionTokens, patternDrawings } from './looks.js';
import type { Brief, Concept, Content, PlannedPage, PlannedSection } from './plan.js';
import type { ResearchSource } from './research.js';

/**
 * Builds the blocks of a site from the checked plan: the patterns of the sections in the
 * direction's look. The rhythm is decided here, not by the model – tones alternate, the opening
 * is a scene, one section per page is the signature (a band in the main colour or a dark one
 * with air), edges lap only where the tone changes, chapters are numbered – so every site has the
 * structure a designer would give it. Blocks the studio does not have yet (a scene, a sticker, a
 * text band) are replaced by plain ones, so the site is whole either way.
 */

/** What the blocks of this studio can do; the site uses the rest only where it can. */
export interface Capabilities {
  scene: boolean;
  sticker: boolean;
  marquee: boolean;
  /** The drawings that draw themselves. */
  illustration: boolean;
  /** Sections with an edge, a surface and air. */
  sectionLooks: boolean;
  cardLooks: boolean;
  /** Headings with a line above and a handwritten word. */
  headingAccents: boolean;
  fonts: ReadonlySet<string>;
}

const hasProp = (registry: BlockRegistry, type: string, prop: string) =>
  Boolean(registry.get(type)?.props.shape[prop]);

export function capabilitiesOf(registry: BlockRegistry, fontIds: readonly string[]): Capabilities {
  return {
    scene: Boolean(registry.get('scene')),
    sticker: Boolean(registry.get('sticker')),
    marquee: Boolean(registry.get('marquee')),
    illustration: Boolean(registry.get('illustration')),
    sectionLooks: hasProp(registry, 'section', 'edge'),
    cardLooks: hasProp(registry, 'card', 'look'),
    headingAccents: hasProp(registry, 'heading', 'accent'),
    fonts: new Set(fontIds),
  };
}

/** A place in the site for one of its own pictures, which the snail paints after. */
export interface ArtSlot {
  slot: 'scene' | 'character' | 'prop1' | 'prop2';
  page: number;
  blockId: string;
  prop: 'backdrop' | 'character' | 'image' | 'src';
  kind: 'scene' | 'cutout';
  subject: string;
  kit: KitId;
  palette: string;
  space?: 'left' | 'center' | 'right';
  /** Other places of the same picture on the page: the character seen again further down. */
  more?: { blockId: string; prop: 'src' }[];
}

export interface BuiltSite {
  tokens: TokensPatch;
  pages: { title: string; blocks: Block[] }[];
  art: ArtSlot[];
  /** Problems the checks found (they never stop a site, the parts are left out). */
  problems: string[];
}

/** Contact details only when they are real: an email, a phone with digits, an address. */
export const realEmail = (value: string | undefined) =>
  value && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? value.trim() : undefined;
export const realPhone = (value: string | undefined) =>
  value && (value.match(/\d/g)?.length ?? 0) >= 6 ? value.trim() : undefined;
export const realAddress = (value: string | undefined) =>
  value && /\d|,/.test(value) && value.trim().length > 6 ? value.trim() : undefined;

/** Text that goes into "a | b" lines must not break them. */
const cell = (value: string) =>
  value
    .replace(/\|/g, '/')
    .replace(/\s*\n\s*/g, ' ')
    .trim();

const valid = (registry: BlockRegistry, block: Block) =>
  Boolean(registry.get(block.type)?.props.safeParse(block.props).success);

export interface BuildInput {
  brief: Brief;
  concept: Concept;
  pages: PlannedPage[];
  direction: Direction;
  capabilities: Capabilities;
  registry: BlockRegistry;
  language?: 'bg' | 'en';
  sources?: readonly ResearchSource[];
  year?: number;
}

export function buildSite({
  brief,
  concept,
  pages,
  direction,
  capabilities: can,
  registry,
  language = 'bg',
  sources = [],
  year = new Date().getFullYear(),
}: BuildInput): BuiltSite {
  const kit = concept.kit ?? direction.kit;
  const art: ArtSlot[] = [];
  const problems: string[] = [];
  const palette = direction.paint;

  const heading = (
    text: string,
    level: number,
    extra: { eyebrow?: string; accent?: string } = {},
  ) => {
    const props: Record<string, unknown> = { text, level };
    if (can.headingAccents) {
      if (extra.eyebrow) props.eyebrow = extra.eyebrow;
      if (extra.accent && text.includes(extra.accent)) {
        props.accent = extra.accent;
        props.accentStyle = direction.accent;
      }
    }
    return newBlock('heading', { props });
  };
  const text = (value: string) => newBlock('text', { props: { text: value } });
  const button = (label: string, href: string, variant: 'primary' | 'secondary' = 'primary') =>
    newBlock('button', { props: { label, href, variant } });
  const columns = (items: Block[][], tabletHalf = true) => {
    const span = items.length >= 4 ? 3 : items.length === 3 ? 4 : items.length === 2 ? 6 : 12;
    return newBlock('columns', {
      children: items.map((children) =>
        newBlock('column', {
          style: {
            base: { span: span as 3 | 4 | 6 | 12 },
            ...(tabletHalf && items.length >= 3 ? { tablet: { span: 6 } } : {}),
          },
          children,
        }),
      ),
    });
  };
  const card = (look: string, children: Block[]) =>
    newBlock('card', {
      props: { variant: 'raised', ...(can.cardLooks && look !== 'none' ? { look } : {}) },
      children,
    });

  const builtPages = pages.map((page, pageIndex) => {
    const home = pageIndex === 0;
    const keys = new Set(page.sections.map((section) => section.key));
    const contactKey = page.sections.find((section) => section.pattern === 'contact')?.key;
    /** A button's address: a section of this page, an email or a phone; else the contact section. */
    const href = (target: string): string | null => {
      const value = target.trim();
      if (/^mailto:|^tel:/i.test(value)) return value;
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
      const key = value.replace(/^#/, '');
      if (keys.has(key)) return `#${key}`;
      return contactKey ? `#${contactKey}` : null;
    };
    const chapters =
      page.sections.filter((section) => !['hero', 'band'].includes(section.pattern)).length >= 3;
    let chapter = 0;
    const eyebrowOf = (value: string | undefined) => {
      if (!value) return undefined;
      chapter += 1;
      return chapters ? `${String(chapter).padStart(2, '0')} · ${value}` : value;
    };

    // Tones: plain and soft by turns; one signature per page (a brand band or a dark section).
    let lastTone = 'plain';
    let signature = false;
    // At most two drawings a page: more would make it a page of drawings.
    let drawings = 0;
    const drawingOf = (pattern: PlannedSection['pattern']): Block[] => {
      const name = patternDrawings[pattern];
      if (!can.illustration || !name || drawings >= 2) return [];
      drawings += 1;
      return [
        newBlock('illustration', {
          props: { art: name, motion: 'scroll', decorative: true, alt: '' },
        }),
      ];
    };
    /** The site's character once more, further down the page (painted once, seen twice). */
    const characterAgain = (): Block[] => {
      const slot = art.find((item) => item.slot === 'character' && item.page === pageIndex);
      if (!can.sticker || !slot || slot.more) return [];
      const sticker = newBlock('sticker', {
        props: {
          src: '',
          alt: '',
          decorative: true,
          pose: 'stand',
          size: 'm',
          align: 'center',
          motion: 'float',
        },
      });
      slot.more = [{ blockId: sticker.id, prop: 'src' }];
      return [sticker];
    };
    const toneOf = (section: PlannedSection): string => {
      let tone = section.pattern === 'contact' ? 'soft' : lastTone === 'plain' ? 'soft' : 'plain';
      if (
        !signature &&
        (section.pattern === 'numbers' || section.pattern === 'quote' || section.pattern === 'cta')
      ) {
        tone = section.pattern === 'numbers' || section.pattern === 'cta' ? 'brand' : 'dark';
        signature = true;
      }
      if (tone === lastTone && tone !== 'plain') tone = 'plain';
      lastTone = tone;
      return tone;
    };

    const blocks: Block[] = [];
    const sectionBlocks = page.sections.map((section) => buildSection(section));
    // Edges only where the next part has another tone, so the edge is seen.
    if (can.sectionLooks && direction.edge !== 'none') {
      sectionBlocks.forEach((block, index) => {
        const next = sectionBlocks[index + 1];
        if (!block || !next || block.type !== 'section') return;
        if ((block.props.tone ?? 'plain') !== (next.props.tone ?? 'plain'))
          block.props.edge = direction.edge;
      });
    }

    function buildSection({ key, pattern, content }: PlannedSection): Block | null {
      switch (pattern) {
        case 'hero': {
          const words = content as Content<'hero'>;
          const children = [
            heading(words.title, 1, { eyebrow: words.eyebrow, accent: words.accent }),
            text(words.lead),
            ...[words.cta, words.cta2].flatMap((cta, index) => {
              const to = cta ? href(cta.target) : null;
              return cta && to ? [button(cta.label, to, index ? 'secondary' : 'primary')] : [];
            }),
          ];
          if (can.scene) {
            const composition = direction.plaque === 'marquee' ? 'center' : concept.art.space;
            const scene = newBlock('scene', {
              props: {
                label: page.title,
                anchor: key,
                plaque: direction.plaque,
                composition,
                atmosphere: direction.air,
                height: 'screen',
                depth: 'parallax',
              },
              children,
            });
            if (home) {
              art.push({
                slot: 'scene',
                page: pageIndex,
                blockId: scene.id,
                prop: 'backdrop',
                kind: 'scene',
                subject: concept.art.scene,
                kit,
                palette,
                space: composition,
              });
              if (concept.art.character)
                art.push({
                  slot: 'character',
                  page: pageIndex,
                  blockId: scene.id,
                  prop: 'character',
                  kind: 'cutout',
                  subject: concept.art.character,
                  kit,
                  palette,
                });
            }
            return scene;
          }
          const opening = newBlock('section', {
            props: { label: page.title, anchor: key, tone: 'dark', height: 'screen' },
            children,
          });
          if (home)
            art.push({
              slot: 'scene',
              page: pageIndex,
              blockId: opening.id,
              prop: 'image',
              kind: 'scene',
              subject: concept.art.scene,
              kit,
              palette,
              space: concept.art.space,
            });
          return opening;
        }
        case 'band': {
          const words = content as Content<'band'>;
          if (can.marquee)
            return newBlock('marquee', {
              props: { text: words.items.map(cell).join('\n'), tone: 'brand', tilt: true },
            });
          return newBlock('section', {
            props: { tone: 'brand' },
            children: [text(words.items.join(' · '))],
          });
        }
        default: {
          const tone = toneOf({ key, pattern, content });
          const section = newBlock('section', {
            props: {
              label: (
                ('title' in content && typeof content.title === 'string' && content.title) ||
                page.title
              ).slice(0, 80),
              anchor: key,
              tone,
              ...(can.sectionLooks && tone === 'soft' && direction.texture !== 'none'
                ? { texture: direction.texture }
                : {}),
              ...(can.sectionLooks && tone === 'dark' && direction.air !== 'none'
                ? { atmosphere: direction.air }
                : {}),
              motion: 'rise',
            },
            children: sectionChildren(pattern, content),
          });
          return section;
        }
      }
    }

    function sectionChildren(pattern: PlannedSection['pattern'], content: Content): Block[] {
      const head = (words: { eyebrow?: string; title?: string; accent?: string }) =>
        words.title
          ? [heading(words.title, 2, { eyebrow: eyebrowOf(words.eyebrow), accent: words.accent })]
          : [];
      /** The heading with the drawing of its kind of section beside it. */
      const drawnHead = (words: { eyebrow?: string; title?: string; accent?: string }) => {
        const title = head(words);
        const drawing = title.length ? drawingOf(pattern) : [];
        return drawing.length
          ? [
              newBlock('columns', {
                children: [
                  newBlock('column', { style: { base: { span: 8 } }, children: title }),
                  newBlock('column', { style: { base: { span: 4 } }, children: drawing }),
                ],
              }),
            ]
          : title;
      };
      switch (pattern) {
        case 'story': {
          const words = content as Content<'story'>;
          const story = [...head(words), ...words.paragraphs.map(text)];
          const subject =
            words.picture === 'character'
              ? concept.art.character
              : words.picture === 'prop1'
                ? concept.art.props[0]
                : words.picture === 'prop2'
                  ? concept.art.props[1]
                  : undefined;
          if (!subject || !can.sticker || art.length >= 4) return story;
          const sticker = newBlock('sticker', {
            props: {
              src: '',
              alt: '',
              decorative: true,
              pose: 'tilt',
              size: 'l',
              align: 'center',
              motion: 'pop',
            },
          });
          const slot =
            words.picture === 'character' ? 'character' : (words.picture as 'prop1' | 'prop2');
          if (!art.some((item) => item.slot === slot))
            art.push({
              slot,
              page: pageIndex,
              blockId: sticker.id,
              prop: 'src',
              kind: 'cutout',
              subject,
              kit,
              palette,
            });
          return [
            newBlock('columns', {
              children: [
                newBlock('column', { style: { base: { span: 7 } }, children: story }),
                newBlock('column', { style: { base: { span: 5 } }, children: [sticker] }),
              ],
            }),
          ];
        }
        case 'services': {
          const words = content as Content<'services'>;
          const icons = new Set<string>(iconIds);
          const look = direction.cards[0] ?? 'none';
          return [
            ...head(words),
            ...(words.intro ? [text(words.intro)] : []),
            columns(
              words.items.map((item) => [
                card(
                  look,
                  icons.has(item.icon ?? '')
                    ? [
                        newBlock('feature', {
                          props: {
                            icon: item.icon,
                            title: item.title,
                            text: item.text,
                            level: 3,
                            layout: 'stacked',
                          },
                        }),
                      ]
                    : [heading(item.title, 3), text(item.text)],
                ),
              ]),
            ),
          ];
        }
        case 'steps': {
          const words = content as Content<'steps'>;
          return [
            ...drawnHead(words),
            columns(
              words.items.map((item, index) => [
                heading(`${index + 1}. ${item.title}`, 3),
                text(item.text),
              ]),
            ),
          ];
        }
        case 'numbers': {
          const words = content as Content<'numbers'>;
          return [
            ...head(words),
            newBlock('stats', {
              props: {
                items: words.items
                  .map((item) => `${cell(item.value)} | ${cell(item.label)}`)
                  .join('\n'),
              },
            }),
          ];
        }
        case 'quote': {
          const words = content as Content<'quote'>;
          return [
            newBlock('quote', {
              props: {
                text: words.text,
                author: words.author,
                ...(words.role ? { role: words.role } : {}),
              },
            }),
          ];
        }
        case 'menu': {
          const words = content as Content<'menu'>;
          const look = can.cardLooks ? 'board' : 'none';
          const lines = words.items.map((item) =>
            text(
              `${item.name}${item.price ? ` · ${item.price}` : ''}${item.note ? `\n${item.note}` : ''}`,
            ),
          );
          return [
            ...head(words),
            columns([[card(look, lines)], ...(words.note ? [[text(words.note)]] : [])], false),
          ];
        }
        case 'schedule': {
          const words = content as Content<'schedule'>;
          const look = direction.cards.includes('ticket')
            ? 'ticket'
            : (direction.cards[0] ?? 'none');
          return [
            ...drawnHead(words),
            columns(
              words.items.map((item) => [
                card(look, [
                  heading(item.time, 3),
                  text(item.text ? `${item.title}\n${item.text}` : item.title),
                ]),
              ]),
            ),
          ];
        }
        case 'faq': {
          const words = content as Content<'faq'>;
          return [
            ...drawnHead(words),
            newBlock('faq', {
              props: {
                items: words.items.map((item) => `${cell(item.q)} | ${cell(item.a)}`).join('\n'),
              },
            }),
          ];
        }
        case 'team': {
          const words = content as Content<'team'>;
          return [
            ...drawnHead(words),
            columns(
              words.items.map((item) => [
                card('polaroid', [
                  heading(item.name, 3),
                  text(item.text ? `${item.role}\n${item.text}` : item.role),
                ]),
              ]),
            ),
          ];
        }
        case 'cta': {
          const words = content as Content<'cta'>;
          const to = href(words.cta.target);
          return [
            heading(words.title, 2, { accent: words.accent }),
            text(words.text),
            ...(to ? [button(words.cta.label, to)] : []),
            ...characterAgain(),
          ];
        }
        case 'contact': {
          const words = content as Content<'contact'>;
          const details = [
            realEmail(words.email) ?? realEmail(brief.contact.email),
            realPhone(words.phone) ?? realPhone(brief.contact.phone),
            realAddress(words.address) ?? realAddress(brief.contact.address),
            words.hours,
          ].filter((value): value is string => Boolean(value?.trim()));
          const known = [
            ...(words.text ? [text(words.text)] : []),
            ...(details.length ? [text(details.join('\n'))] : []),
          ];
          const again = known.length ? characterAgain() : [];
          const info = known.length
            ? [...known, ...(again.length ? again : drawingOf(pattern))]
            : known;
          const form = words.form
            ? [
                newBlock('contact-form', {
                  props: { submitLabel: language === 'en' ? 'Send' : 'Изпрати' },
                }),
              ]
            : [];
          return [
            ...head(words),
            ...(form.length && info.length
              ? [
                  newBlock('columns', {
                    children: [
                      newBlock('column', { style: { base: { span: 5 } }, children: info }),
                      newBlock('column', { style: { base: { span: 7 } }, children: form }),
                    ],
                  }),
                ]
              : [...info, ...form]),
          ];
        }
        default:
          return [];
      }
    }

    // The menu of a one-page site: its chapters; pages are added to it by the studio.
    const links = page.sections
      .filter(
        (section) => !['hero', 'band'].includes(section.pattern) && 'title' in section.content,
      )
      .slice(0, 5)
      .map((section) => {
        const words = section.content as { eyebrow?: string; title?: string };
        return `${cell(words.eyebrow ?? words.title ?? section.key)} | #${section.key}`;
      });
    blocks.push(
      newBlock('navigation', {
        props: { brand: brief.name, links: links.join('\n') || `${cell(page.title)} | #main` },
      }),
    );
    for (const block of sectionBlocks) if (block) blocks.push(block);
    if (home && sources.length) {
      const label = language === 'bg' ? 'Източници' : 'Sources';
      blocks.push(
        newBlock('section', {
          props: { label, anchor: 'site-sources' },
          children: [
            heading(label, 2),
            ...sources.map((source) => button(source.title, source.url, 'secondary')),
          ],
        }),
      );
    }
    blocks.push(newBlock('footer', { props: { text: `© ${year} ${brief.name}` } }));
    return { title: page.title, blocks };
  });

  // Every page is checked as a page: the block rules and accessibility. A block that breaks
  // them is left out (and said); the site is never sent broken.
  for (const page of builtPages) {
    const clean = (blocks: Block[]): Block[] =>
      blocks
        .filter((block) => {
          if (valid(registry, block)) return true;
          problems.push(`${page.title}: a ${block.type} block was left out`);
          return false;
        })
        .map((block) => ({ ...block, children: clean(block.children) }));
    page.blocks = clean(page.blocks);
    const anchors = new Set(['main']);
    for (const root of page.blocks)
      walk(root, (block) => {
        if (typeof block.props.anchor === 'string') anchors.add(block.props.anchor);
      });
    for (const root of page.blocks)
      walk(root, (block) => {
        if (
          block.type === 'button' &&
          typeof block.props.href === 'string' &&
          block.props.href.startsWith('#') &&
          !anchors.has(block.props.href.slice(1))
        )
          block.props.href = '';
        if (block.type === 'navigation' && typeof block.props.links === 'string')
          block.props.links = block.props.links
            .split('\n')
            .filter((line) => anchors.has(line.split('|').at(-1)?.trim().slice(1) ?? ''))
            .join('\n');
      });
    const checked = validate(
      createPage({ id: 'check', title: page.title, children: page.blocks }),
      registry,
    );
    if (!checked.ok)
      problems.push(`${page.title}: ${checked.issues.map((issue) => issue.message).join('; ')}`);
    for (const issue of checkA11y(
      createPage({ id: 'check', title: page.title, children: page.blocks }),
      registry,
    ))
      if (issue.severity === 'error') problems.push(`${page.title}: ${issue.ruleId}`);
  }

  const tokens = directionTokens(direction, can.fonts);
  // A kit that does not exist any more falls back to the direction's own.
  if (!kits[kit]) problems.push(`unknown kit ${kit}`);
  return { tokens, pages: builtPages, art: art.slice(0, 4), problems };
}
