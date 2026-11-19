import type { KitId } from '../art/kits.js';

/**
 * The snail's sense of style: sixteen design directions a designer would choose between, each a
 * whole decision – colours (every text colour at least 4.5:1 on the background, a test checks),
 * two fonts and a handwritten accent, corners, the plaque of the opening, the edges, surfaces and
 * objects of the sections, the air, the style of the pictures and the voice of the words. The
 * model picks a direction by what the site is for; it never mixes colours or fonts by itself, so
 * a site never looks thrown together.
 */

export const directionIds = [
  'night-fair',
  'morning-street',
  'golden-hills',
  'lantern-night',
  'editorial',
  'swiss',
  'riso-zine',
  'botanical',
  'quiet-luxury',
  'retro-poster',
  'playful',
  'ceramic',
  'coastal',
  'notebook',
  'craft',
  'retro-future',
] as const;
export type DirectionId = (typeof directionIds)[number];

export type Plaque = 'none' | 'paper' | 'glass' | 'sign' | 'marquee' | 'ticket';
export type Edge = 'none' | 'wave' | 'torn' | 'scallop' | 'zigzag' | 'hills';
export type Texture = 'none' | 'grain' | 'paper' | 'dots' | 'grid';
export type CardLook = 'none' | 'ticket' | 'polaroid' | 'note' | 'board' | 'stamp';
export type Air =
  'none' | 'snow' | 'sparkles' | 'fireflies' | 'petals' | 'confetti' | 'leaves' | 'stars';
export type Accent = 'script' | 'elegant' | 'highlight' | 'underline';

export interface Direction {
  id: DirectionId;
  name: { bg: string; en: string };
  /** What kinds of sites it suits (for the model). */
  suits: string;
  /** Three words of its feeling. */
  mood: string;
  colors: { primary: string; secondary: string; background: string; text: string; accent: string };
  /**
   * Fonts in the order wanted; the first the studio has is used (later ones are plain ones). The
   * heading and the text agree on the Bulgarian forms of the letters (`bulgarianForms`), with
   * every font and with only the plain ones.
   */
  fonts: { heading: readonly string[]; body: readonly string[] };
  accent: Accent;
  radii: { sm: number; md: number; lg: number };
  spacing: number;
  kit: KitId;
  plaque: Plaque;
  edge: Edge;
  texture: Texture;
  cards: readonly CardLook[];
  air: Air;
  /** How the words sound (for the model). */
  voice: string;
  /** The palette in words, for the pictures. */
  paint: string;
}

const soft = { sm: 4, md: 10, lg: 18 };
const round = { sm: 8, md: 16, lg: 26 };
const sharp = { sm: 0, md: 2, lg: 4 };

export const directions: Readonly<Record<DirectionId, Direction>> = {
  'night-fair': {
    id: 'night-fair',
    name: { bg: 'Нощен панаир', en: 'Night fair' },
    suits: 'fairs, festivals, hackathons, school events, markets, concerts',
    mood: 'festive, warm, playful',
    colors: {
      primary: '#c2352b',
      secondary: '#1f5f7a',
      background: '#fff8ef',
      text: '#1f1626',
      accent: '#a5480a',
    },
    fonts: { heading: ['dela-gothic-one', 'montserrat'], body: ['onest', 'montserrat'] },
    accent: 'script',
    radii: soft,
    spacing: 0.25,
    kit: 'cartoon',
    plaque: 'marquee',
    edge: 'torn',
    texture: 'paper',
    cards: ['ticket', 'note'],
    air: 'sparkles',
    voice:
      'an invitation shouted from a stage, but warm: short lines, dates and times first, verbs that pull people in',
    paint: 'deep navy, coral red, warm gold and cream',
  },
  'morning-street': {
    id: 'morning-street',
    name: { bg: 'Утринна улица', en: 'Morning street' },
    suits: 'shops, bakeries, cafés, crafts, family businesses, local services',
    mood: 'friendly, crafted, sunny',
    colors: {
      primary: '#a3402a',
      secondary: '#3f6b4f',
      background: '#fbf6ee',
      text: '#2a211c',
      accent: '#8a5a12',
    },
    fonts: { heading: ['playfair-display', 'pt-serif'], body: ['jost', 'noto-sans'] },
    accent: 'script',
    radii: soft,
    spacing: 0.25,
    kit: 'gouache',
    plaque: 'paper',
    edge: 'wave',
    texture: 'paper',
    cards: ['note', 'polaroid'],
    air: 'none',
    voice:
      'the owner talking across the counter: first person plural, concrete things (what, when, how much), no big words',
    paint: 'cream, terracotta, sage green and warm gold',
  },
  'golden-hills': {
    id: 'golden-hills',
    name: { bg: 'Златни хълмове', en: 'Golden hills' },
    suits: 'towns, schools, conferences, tourism, communities, places with a landmark',
    mood: 'proud, open, warm',
    colors: {
      primary: '#9e2a2b',
      secondary: '#7a4510',
      background: '#fff7f0',
      text: '#2b1a17',
      accent: '#a8402c',
    },
    fonts: { heading: ['unbounded', 'montserrat'], body: ['manrope', 'montserrat'] },
    accent: 'elegant',
    radii: soft,
    spacing: 0.3,
    kit: 'landscape',
    plaque: 'none',
    edge: 'hills',
    texture: 'grain',
    cards: ['polaroid', 'none'],
    air: 'none',
    voice:
      'a host proud of the place: names the place and its landmark, numbers that show scale, a clear call to come',
    paint: 'warm orange, deep red, peach and dusty pink at sunset',
  },
  'lantern-night': {
    id: 'lantern-night',
    name: { bg: 'Фенер в нощта', en: 'Lantern night' },
    suits: 'blogs, writers, cosy cafés, music, night events, wellbeing, apps about people',
    mood: 'cosy, quiet, intimate',
    colors: {
      primary: '#ffc46b',
      secondary: '#9fd3c7',
      background: '#1b1730',
      text: '#f6efe4',
      accent: '#ffb3a1',
    },
    fonts: { heading: ['cormorant-garamond', 'lora'], body: ['lora'] },
    accent: 'elegant',
    radii: soft,
    spacing: 0.3,
    kit: 'gouache',
    plaque: 'glass',
    edge: 'hills',
    texture: 'grain',
    cards: ['polaroid', 'none'],
    air: 'fireflies',
    voice:
      'a letter written at night: calm sentences, one image per paragraph, an honest small promise',
    paint: 'violet dusk, warm lamp amber, soft teal and peach',
  },
  editorial: {
    id: 'editorial',
    name: { bg: 'Редакционна', en: 'Editorial' },
    suits: 'writers, architects, lawyers, consultants, magazines, galleries',
    mood: 'confident, literate, calm',
    colors: {
      primary: '#b3261e',
      secondary: '#2f4a5a',
      background: '#f7f3ec',
      text: '#161412',
      accent: '#6b4e16',
    },
    fonts: { heading: ['cormorant-garamond', 'pt-serif'], body: ['manrope', 'noto-sans'] },
    accent: 'underline',
    radii: sharp,
    spacing: 0.3,
    kit: 'ink',
    plaque: 'paper',
    edge: 'none',
    texture: 'none',
    cards: ['none', 'stamp'],
    air: 'none',
    voice:
      'a good magazine: precise headlines, one idea per paragraph, quotes and numbers as proof',
    paint: 'warm grey, sepia ink, ochre and a touch of red',
  },
  swiss: {
    id: 'swiss',
    name: { bg: 'Швейцарска', en: 'Swiss' },
    suits: 'tech, engineering, studios, startups, data, architecture',
    mood: 'clear, exact, modern',
    colors: {
      primary: '#d0021b',
      secondary: '#0b5cad',
      background: '#ffffff',
      text: '#111111',
      accent: '#a14a00',
    },
    fonts: { heading: ['onest', 'noto-sans'], body: ['onest', 'noto-sans'] },
    accent: 'highlight',
    radii: sharp,
    spacing: 0.25,
    kit: 'flat',
    plaque: 'paper',
    edge: 'none',
    texture: 'grid',
    cards: ['none'],
    air: 'none',
    voice: 'an engineer who writes well: plain verbs, exact numbers, no adjectives without proof',
    paint: 'white, signal red, deep blue and light grey',
  },
  'riso-zine': {
    id: 'riso-zine',
    name: { bg: 'Ризограф зин', en: 'Riso zine' },
    suits: 'youth clubs, music, art, student projects, bold events, zines',
    mood: 'loud, young, handmade',
    colors: {
      primary: '#c4185c',
      secondary: '#00706b',
      background: '#fff6f1',
      text: '#1e1a2e',
      accent: '#8d5b00',
    },
    fonts: { heading: ['dela-gothic-one', 'montserrat'], body: ['onest', 'montserrat'] },
    accent: 'highlight',
    radii: sharp,
    spacing: 0.25,
    kit: 'riso',
    plaque: 'ticket',
    edge: 'zigzag',
    texture: 'grain',
    cards: ['note', 'stamp'],
    air: 'confetti',
    voice:
      'a flyer handed out at school: direct, a bit cheeky, short lines, the place and the time',
    paint: 'fluorescent pink, teal and sunflower yellow',
  },
  botanical: {
    id: 'botanical',
    name: { bg: 'Ботаническа', en: 'Botanical' },
    suits: 'florists, gardens, eco organisations, wellness, nature, NGOs',
    mood: 'fresh, caring, rooted',
    colors: {
      primary: '#2f6b3a',
      secondary: '#7a4e1d',
      background: '#f8f6ef',
      text: '#1f2a1f',
      accent: '#9c3d1a',
    },
    fonts: { heading: ['alegreya', 'pt-serif'], body: ['rubik', 'pt-sans'] },
    accent: 'elegant',
    radii: round,
    spacing: 0.3,
    kit: 'papercut',
    plaque: 'sign',
    edge: 'scallop',
    texture: 'paper',
    cards: ['note', 'none'],
    air: 'leaves',
    voice: 'a neighbour who gardens: warm, practical, what we grow and how to join',
    paint: 'leaf green, sun yellow, clay red and sky blue',
  },
  'quiet-luxury': {
    id: 'quiet-luxury',
    name: { bg: 'Тиха разкош', en: 'Quiet luxury' },
    suits: 'salons, jewellery, wine, hotels, fashion, fine dining',
    mood: 'refined, calm, rare',
    colors: {
      primary: '#d8b77a',
      secondary: '#a9c2b4',
      background: '#15130f',
      text: '#f3ece0',
      accent: '#e6a98f',
    },
    fonts: { heading: ['prata', 'pt-serif'], body: ['tenor-sans', 'pt-sans'] },
    accent: 'elegant',
    radii: sharp,
    spacing: 0.375,
    kit: 'ink',
    plaque: 'glass',
    edge: 'none',
    texture: 'grain',
    cards: ['none'],
    air: 'none',
    voice:
      'few words, chosen: materials, places, hours; never "luxury" or "exclusive" said out loud',
    paint: 'charcoal, champagne gold, sage and soft rose',
  },
  'retro-poster': {
    id: 'retro-poster',
    name: { bg: 'Ретро афиш', en: 'Retro poster' },
    suits: 'bars, theatres, barbers, cinemas, vintage shops, bands',
    mood: 'bold, nostalgic, theatrical',
    colors: {
      primary: '#8e2a2a',
      secondary: '#2e5a52',
      background: '#fbf3e2',
      text: '#2a1a14',
      accent: '#8a5a00',
    },
    fonts: { heading: ['yeseva-one', 'pt-serif'], body: ['oswald', 'pt-sans'] },
    accent: 'script',
    radii: soft,
    spacing: 0.25,
    kit: 'linocut',
    plaque: 'sign',
    edge: 'torn',
    texture: 'paper',
    cards: ['stamp', 'ticket'],
    air: 'none',
    voice: 'an old poster: a big promise, the hour, the place, a wink',
    paint: 'mustard, burgundy, bottle green and cream',
  },
  playful: {
    id: 'playful',
    name: { bg: 'Игрива', en: 'Playful' },
    suits: 'kids, schools, birthdays, games, camps, toy shops',
    mood: 'cheerful, bright, safe',
    colors: {
      primary: '#1d4ed8',
      secondary: '#0f766e',
      background: '#fffdf6',
      text: '#1b1b2f',
      accent: '#b4340a',
    },
    fonts: { heading: ['unbounded', 'comfortaa'], body: ['manrope', 'noto-sans'] },
    accent: 'script',
    radii: round,
    spacing: 0.3,
    kit: 'cartoon',
    plaque: 'paper',
    edge: 'scallop',
    texture: 'dots',
    cards: ['note', 'polaroid'],
    air: 'confetti',
    voice: 'a good teacher: simple words, lots of verbs, everything explained to the parents too',
    paint: 'sky blue, sunny yellow, grass green and tomato red',
  },
  ceramic: {
    id: 'ceramic',
    name: { bg: 'Керамика', en: 'Ceramic' },
    suits: 'studios, ceramics, interiors, yoga, slow brands, handmade goods',
    mood: 'slow, tactile, honest',
    colors: {
      primary: '#8b4a32',
      secondary: '#4f5f4a',
      background: '#f6f0e8',
      text: '#2b2420',
      accent: '#7a5520',
    },
    fonts: { heading: ['tenor-sans', 'pt-sans'], body: ['literata', 'pt-serif'] },
    accent: 'elegant',
    radii: round,
    spacing: 0.375,
    kit: 'gouache',
    plaque: 'paper',
    edge: 'wave',
    texture: 'paper',
    cards: ['none', 'polaroid'],
    air: 'none',
    voice: 'a maker describing the work: materials, hands, time; quiet confidence',
    paint: 'clay, sand, olive and warm white',
  },
  coastal: {
    id: 'coastal',
    name: { bg: 'Крайбрежна', en: 'Coastal' },
    suits: 'guesthouses, tourism, sailing, seafood, summer camps',
    mood: 'breezy, sunny, relaxed',
    colors: {
      primary: '#0f5c78',
      secondary: '#2c6e5a',
      background: '#f6f8f7',
      text: '#10242e',
      accent: '#9a4a14',
    },
    fonts: { heading: ['playfair-display', 'pt-serif'], body: ['jost', 'noto-sans'] },
    accent: 'script',
    radii: round,
    spacing: 0.3,
    kit: 'landscape',
    plaque: 'paper',
    edge: 'wave',
    texture: 'none',
    cards: ['polaroid', 'none'],
    air: 'none',
    voice: 'a host by the sea: the view, the distance to the beach, breakfast times, how to book',
    paint: 'sea blue, sand, white and coral',
  },
  notebook: {
    id: 'notebook',
    name: { bg: 'Тетрадка', en: 'Notebook' },
    suits: 'teachers, students, tutoring, personal blogs, courses',
    mood: 'curious, helpful, personal',
    colors: {
      primary: '#2b4fb3',
      secondary: '#2f6b4a',
      background: '#fbfaf6',
      text: '#1f2430',
      accent: '#a33b1d',
    },
    fonts: { heading: ['literata', 'pt-serif'], body: ['rubik', 'noto-sans'] },
    accent: 'script',
    radii: soft,
    spacing: 0.25,
    kit: 'ink',
    plaque: 'paper',
    edge: 'torn',
    texture: 'grid',
    cards: ['note', 'polaroid'],
    air: 'none',
    voice: 'a favourite teacher: clear, encouraging, examples before rules',
    paint: 'pencil blue, paper white, a touch of red and green',
  },
  craft: {
    id: 'craft',
    name: { bg: 'Занаят', en: 'Craft' },
    suits: 'makers, workshops, food producers, farms, honey, wine cellars',
    mood: 'earthy, sturdy, true',
    colors: {
      primary: '#7c3a1e',
      secondary: '#3b5a3a',
      background: '#f5ecdc',
      text: '#2a1f16',
      accent: '#6e4a12',
    },
    fonts: { heading: ['alegreya', 'pt-serif'], body: ['jost', 'pt-sans'] },
    accent: 'script',
    radii: sharp,
    spacing: 0.3,
    kit: 'linocut',
    plaque: 'sign',
    edge: 'torn',
    texture: 'paper',
    cards: ['stamp', 'note'],
    air: 'none',
    voice: 'the maker in the workshop: what it is made of, where, how long it takes, how to order',
    paint: 'kraft brown, ink black, deep red and moss green',
  },
  'retro-future': {
    id: 'retro-future',
    name: { bg: 'Ретро-бъдеще', en: 'Retro future' },
    suits: 'tech events, games, music producers, science clubs, hackathons at night',
    mood: 'electric, curious, bold',
    colors: {
      primary: '#ffb347',
      secondary: '#5ee6d0',
      background: '#120f24',
      text: '#f1ecff',
      accent: '#ff8fb1',
    },
    fonts: { heading: ['unbounded', 'montserrat'], body: ['manrope', 'montserrat'] },
    accent: 'highlight',
    radii: round,
    spacing: 0.25,
    kit: 'riso',
    plaque: 'glass',
    edge: 'none',
    texture: 'grain',
    cards: ['ticket', 'none'],
    air: 'stars',
    voice: 'a launch countdown: short, energetic, numbers and times, what you will build',
    paint: 'deep violet, amber, aqua and pink',
  },
};

/** The first of the wanted fonts the studio has (it always has the plain ones at the end). */
/**
 * Fonts that draw the Bulgarian forms of the letters on a Bulgarian page (д like g, т like m, в
 * like b), found by drawing the letters with lang="bg" and with lang="ru". A page that mixes them
 * with a font that does not looks wrong, so the two fonts of a direction agree.
 */
export const bulgarianForms: ReadonlySet<string> = new Set([
  'montserrat',
  'lora',
  'unbounded',
  'cormorant-garamond',
  'manrope',
]);

export function pickFont(wanted: readonly string[], available: ReadonlySet<string>): string {
  return wanted.find((id) => available.has(id)) ?? wanted[wanted.length - 1] ?? 'system-sans';
}

/** The list the model chooses from: one line per direction. */
export function directionCatalogue(): string {
  return directionIds
    .map((id) => `${id}: ${directions[id].mood}; for ${directions[id].suits}`)
    .join('\n');
}
