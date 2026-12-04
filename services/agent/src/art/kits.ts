/**
 * The ways the snail paints the pictures of a site (and of the ready-made sites): eight styles a
 * designer would choose between, each tried out on AI Horde. A style names a real way of making
 * pictures – gouache, a paper cut-out, a risograph print – so the result looks made by hand, not
 * by a machine: one medium, one light, a limited palette and no text in the picture.
 *
 * Scenes (the painting across the opening of a site) and cut-outs (a character, an object)
 * come from a model that follows a long description well; a cut-out is painted on plain white
 * and its background is removed here (U-2-NetP). A site uses one style for all its pictures, so
 * they belong together.
 */

export const kitIds = [
  'gouache',
  'landscape',
  'cartoon',
  'ink',
  'flat',
  'papercut',
  'riso',
  'linocut',
] as const;
export type KitId = (typeof kitIds)[number];

/** A model of AI Horde and the settings it needs (from its entry in the Horde model reference). */
export interface ModelPreset {
  models: readonly string[];
  params: Readonly<Record<string, string | number | boolean>>;
  /** Whether the model reads a negative prompt (at cfg 1 it does not). */
  negative: boolean;
  /** Whether it can paint on a transparent background (Layer Diffuse). */
  transparent: boolean;
}

/** FLUX.1 [schnell]: 3–8 steps, cfg 1–4, k_euler with karras. Follows long descriptions well. */
export const flux: ModelPreset = {
  models: ['Flux.1-Schnell fp8 (Compact)'],
  params: { steps: 6, cfg_scale: 1, sampler_name: 'k_euler', scheduler: 'karras' },
  negative: false,
  transparent: false,
};

/** Z-Image-Turbo: exactly 9 steps, cfg 1, k_euler with the simple schedule. */
export const zImage: ModelPreset = {
  models: ['Z-Image-Turbo'],
  params: { steps: 9, cfg_scale: 1, sampler_name: 'k_euler', scheduler: 'simple' },
  negative: false,
  transparent: false,
};

/** SDXL models that need no refiner: they read a negative prompt and paint on transparency. */
export const sdxl: ModelPreset = {
  models: ['AlbedoBase XL 3.1', 'AlbedoBase XL (SDXL)', 'Juggernaut XL'],
  params: { steps: 30, cfg_scale: 6, sampler_name: 'k_dpmpp_2m', karras: true },
  negative: true,
  transparent: true,
};

export interface ArtKit {
  id: KitId;
  name: { bg: string; en: string };
  /** One line for the site maker: what the style feels like and what it suits. */
  look: string;
  /** How every scene of the style starts: the medium, the light, the surface. */
  medium: string;
  /** How a cut-out starts: the medium alone, without a place (no sky, ground or horizon). */
  object: string;
  /** What is unwanted, for the models that read it. */
  avoid: string;
  scene: ModelPreset;
  cutout: ModelPreset;
}

/** Unwanted in every picture: the marks of a machine, words, and broken bodies. */
export const commonAvoid =
  'photo, photorealistic, 3d render, cgi, glossy plastic, airbrushed, text, letters, words, typography, watermark, signature, logo, frame, border, blurry, lowres, jpeg artifacts, deformed, bad anatomy, extra limbs, extra fingers, distorted face, oversaturated, neon glow, collage, multiple panels';

export const kits: Readonly<Record<KitId, ArtKit>> = {
  gouache: {
    id: 'gouache',
    name: { bg: 'Гваш', en: 'Gouache' },
    look: 'warm storybook gouache: cosy, crafted, calm; cafés, bakeries, crafts, children, books',
    medium:
      'A gouache painting in the style of a modern storybook: opaque matte paint with visible dry-brush strokes, soft painterly edges, simplified shapes, gentle warm light, muted harmonious colours, fine paper grain.',
    object:
      'A gouache illustration in the style of a modern storybook: opaque matte paint with visible dry-brush strokes, soft painterly edges, simplified shapes, gentle warm light and muted harmonious colours.',
    avoid: 'hard outlines, vector, flat colour fills, gradients',
    scene: flux,
    cutout: flux,
  },
  landscape: {
    id: 'landscape',
    name: { bg: 'Пейзаж на слоеве', en: 'Layered landscape' },
    look: 'a painted place in layers at golden hour: towns, schools, events, tourism, communities',
    medium:
      'A flat painted landscape illustration built from layered silhouettes, with atmospheric depth from a warm foreground to a hazy background, soft clouds with dry-brush edges, simplified buildings, a smooth gradient sky, gouache texture and golden-hour light.',
    object:
      'A flat painted illustration made of simple layered shapes with a soft gouache texture and warm golden-hour colours.',
    avoid: 'outlines, photographic detail, busy textures',
    scene: flux,
    cutout: flux,
  },
  cartoon: {
    id: 'cartoon',
    name: { bg: 'Анимационен', en: 'Cartoon' },
    look: 'bold friendly cartoon with clean outlines: fairs, festivals, games, kids, hackathons',
    medium:
      'A hand-drawn cartoon illustration with bold clean dark-brown outlines of even weight, flat cel shading with one soft shadow tone, warm saturated but harmonious colours, rounded friendly shapes and subtle paper grain, like the background art of an animated series.',
    object:
      'A hand-drawn cartoon illustration with bold clean dark-brown outlines of even weight, flat cel shading with one soft shadow tone, warm saturated but harmonious colours and rounded friendly shapes.',
    avoid: 'realistic shading, sketchy lines, thin lines, gradients',
    scene: flux,
    cutout: flux,
  },
  ink: {
    id: 'ink',
    name: { bg: 'Туш и акварел', en: 'Ink and watercolour' },
    look: 'loose ink and watercolour sketchbook: editorial, studios, architects, writers, travel',
    medium:
      'A loose ink-and-watercolour illustration: confident fine pen lines, transparent watercolour washes that bleed softly, white paper showing through, a restrained palette and the feel of an editorial sketchbook.',
    object:
      'A loose ink-and-watercolour illustration: confident fine pen lines and transparent watercolour washes in a restrained palette.',
    avoid: 'heavy outlines, flat colour, digital painting, dark background',
    scene: flux,
    cutout: flux,
  },
  flat: {
    id: 'flat',
    name: { bg: 'Плосък със зърно', en: 'Flat with grain' },
    look: 'modern flat shapes with grain: tech, services, startups, clean portfolios',
    medium:
      'A flat vector-style illustration with a soft grain texture, simple geometric shapes, a limited palette of four colours, subtle gradients and a clean modern editorial composition.',
    object:
      'A flat vector-style illustration with a soft grain texture, simple geometric shapes, a limited palette of four colours and subtle gradients.',
    avoid: 'outlines, realistic textures, clutter',
    scene: flux,
    cutout: flux,
  },
  papercut: {
    id: 'papercut',
    name: { bg: 'Изрязана хартия', en: 'Paper cut-out' },
    look: 'layered paper craft with soft shadows: organisations, nature, education, gentle brands',
    medium:
      'A layered paper-cut illustration made of matte coloured craft paper, each layer casting a soft shadow on the one behind it, handmade imperfect edges, gentle depth and the feeling of a diorama.',
    object:
      'A paper-cut illustration made of matte coloured craft paper layers with soft shadows between them and handmade imperfect edges.',
    avoid: 'outlines, glossy, digital gradients, realistic',
    scene: flux,
    cutout: flux,
  },
  riso: {
    id: 'riso',
    name: { bg: 'Ризограф', en: 'Risograph' },
    look: 'zine-like risograph print in spot colours: youth, music, art, clubs, bold events',
    medium:
      'A risograph print illustration in three spot colours with visible halftone grain, slight misregistration between the colour layers, bold simple shapes and overprinted colours mixing where they meet, in a zine aesthetic.',
    object:
      'A risograph print illustration in three spot colours with visible halftone grain, slight misregistration and bold simple shapes.',
    avoid: 'smooth gradients, realistic shading, glossy',
    scene: flux,
    cutout: flux,
  },
  linocut: {
    id: 'linocut',
    name: { bg: 'Линогравюра', en: 'Linocut' },
    look: 'carved linocut print, two colours on cream paper: crafts, food, folk, farms, books',
    medium:
      'A linocut print with bold carved lines and visible gouge marks, high contrast, textured ink with uneven coverage, two colours on cream paper and a folk-art simplicity.',
    object:
      'A linocut print with bold carved lines, visible gouge marks, high contrast and textured ink in two colours.',
    avoid: 'smooth gradients, colour photo, glossy, thin lines',
    scene: flux,
    cutout: flux,
  },
};

/** Unwanted around a cut-out: anything that makes it a scene instead of an object. */
export const placeAvoid =
  'scenery, landscape, sky, sun, clouds, horizon, ground, floor, grass field, room, background, frame, vignette, shadow on the ground';

/** Where the calm part of a scene is, for the words of the plaque over it. */
export type Space = 'left' | 'center' | 'right';

export interface ArtRequest {
  kit: KitId;
  kind: 'scene' | 'cutout';
  /** What is in the picture, in English, without the style. */
  subject: string;
  /** The colours of the site, in words ("deep navy, coral red and warm gold"). */
  palette?: string;
  space?: Space;
}

export interface ArtPrompt {
  prompt: string;
  negative?: string;
  preset: ModelPreset;
}

const spaceWords: Record<Space, string> = {
  left: 'The left third of the picture is calm and open, with little detail, leaving room for words.',
  center: 'The middle of the picture is calm and open, with little detail, leaving room for words.',
  right:
    'The right third of the picture is calm and open, with little detail, leaving room for words.',
};

/**
 * The prompt of one picture: the medium of its style first, then what is in it, the colours of the
 * site and, for a scene, where the words will stand. Only wanted things are named – a model draws
 * every noun it reads, also after "no" – and the unwanted go into the negative prompt, for the
 * models that read one.
 */
export function artPrompt(request: ArtRequest, brush?: ModelPreset): ArtPrompt {
  const kit = kits[request.kit];
  const preset = brush ?? (request.kind === 'scene' ? kit.scene : kit.cutout);
  const parts = [request.kind === 'scene' ? kit.medium : kit.object, request.subject.trim()];
  if (request.palette?.trim()) parts.push(`Colour palette: ${request.palette.trim()}.`);
  if (request.kind === 'scene') {
    parts.push('A wide establishing view with depth, seen from eye level or a little above.');
    if (request.space) parts.push(spaceWords[request.space]);
  } else {
    parts.push(
      'One single object alone, the whole of it visible with clear space around it, centred on a plain flat white background.',
    );
  }
  const prompt = parts.map((part) => (/[.!?]$/.test(part) ? part : `${part}.`)).join(' ');
  return {
    prompt,
    preset,
    ...(preset.negative
      ? {
          negative: `${commonAvoid}, ${kit.avoid}${request.kind === 'cutout' ? `, ${placeAvoid}` : ''}`,
        }
      : {}),
  };
}
