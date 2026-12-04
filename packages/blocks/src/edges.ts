/**
 * The bottom edge of a section or a scene: straight, a wave, torn paper, scallops, a zigzag or
 * rolling hills. The edge is cut out of the part itself (a CSS mask) and laps over the top of
 * the next one, so the page reads as layers of paper or land instead of stacked boxes. It is
 * only a shape: no picture to download, nothing that moves.
 */
export const edges = ['none', 'wave', 'torn', 'scallop', 'zigzag', 'hills'] as const;
export type Edge = (typeof edges)[number];

/** How tall the edge is, in px. */
const depth = 32;

const svg = (viewBox: string, path: string, stretch: boolean) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}'${stretch ? " preserveAspectRatio='none'" : ''}><path d='${path}'/></svg>`,
  )}")`;

/** The shape under the straight part: filled at the top, the edge along the bottom. */
const shapes: Record<Exclude<Edge, 'none'>, { image: string; size: string }> = {
  // Repeating shapes keep their proportions on every width; free ones stretch across it.
  wave: {
    image: svg('0 0 240 32', 'M0 0H240V14C210 26 150 26 120 14S30 2 0 14Z', false),
    size: `240px ${depth}px`,
  },
  scallop: {
    image: svg('0 0 48 32', 'M0 0H48V10A24 20 0 0 1 0 10Z', false),
    size: `48px ${depth}px`,
  },
  zigzag: {
    image: svg('0 0 40 32', 'M0 0H40V8L20 30L0 8Z', false),
    size: `40px ${depth}px`,
  },
  torn: {
    image: svg(
      '0 0 1200 32',
      'M0 0H1200V12L1172 20L1141 9L1110 22L1076 13L1043 24L1008 10L978 18L941 8L906 23L871 13L838 26L801 14L763 20L731 9L694 23L659 12L624 21L585 10L548 25L512 14L474 19L442 8L405 22L369 12L333 26L296 13L261 20L225 9L188 23L152 12L114 24L79 10L44 19L0 11Z',
      true,
    ),
    size: `100% ${depth}px`,
  },
  hills: {
    image: svg(
      '0 0 1200 32',
      'M0 0H1200V10C1110 26 1010 28 900 16C820 7 740 4 650 15C560 26 470 30 360 18C270 8 170 6 90 16C50 21 20 20 0 16Z',
      true,
    ),
    size: `100% ${depth}px`,
  },
};

/** The class of an edge on a section or a scene; '' for a straight edge. */
export function edgeClass(edge: Edge | undefined): string {
  return edge && edge !== 'none' ? `t-edge t-edge--${edge}` : '';
}

/** How many parts with an edge in a row are stacked in the right order (see below). */
const chain = 8;

/**
 * The CSS of every edge, and the room the next part leaves for the edge lapping over it. A part
 * with an edge lies over the next one; when the next one has an edge too, the first must still
 * lie over it, so each part is lifted by the number of edged parts that follow it.
 */
export const edgeCss = [
  `:where(.t-edge) { position: relative; z-index: 1; margin-bottom: -${depth}px; padding-bottom: calc(var(--space-8) + ${depth}px); }`,
  ...Array.from({ length: chain }, (_, index) => {
    const following = Array.from({ length: index + 1 }, () => '+ .t-edge').join(' ');
    return `:where(.t-edge:has(${following})) { z-index: ${index + 2}; }`;
  }),
  `:where(.t-edge + .t-section, .t-edge + .t-scene, .t-edge + .t-footer) { padding-top: calc(var(--space-8) + ${depth}px); }`,
  ':where(.t-edge + .t-footer) { border-top-color: transparent; }',
  // The last part of the main content keeps its edge to itself: the footer is outside it.
  ':where(.t-page > .t-edge:last-child) { margin-bottom: 0; }',
  ...(Object.keys(shapes) as Exclude<Edge, 'none'>[]).map((edge) => {
    const { image, size } = shapes[edge];
    const mask = `linear-gradient(#000 0 0) top / 100% calc(100% - ${depth - 1}px) no-repeat, ${image} bottom left / ${size} repeat-x`;
    return `:where(.t-edge--${edge}) { -webkit-mask: ${mask}; mask: ${mask}; }`;
  }),
].join('\n');
