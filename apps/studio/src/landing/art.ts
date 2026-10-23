/**
 * The pictures of the atelier: objects on a designer's desk, cut out of their sheets with the same
 * soft shadow (media/atelier). Every one is decoration – the page says everything in words – so
 * they are shown with an empty alt. The desk and cork textures are tiles used from landing.css.
 *
 * They are found by name: a picture that is not there yet (see docs/landing/atelier.md) is simply
 * missing, and what would show it draws itself instead until it is added.
 */
const files = import.meta.glob<string>('./media/atelier/*.webp', {
  eager: true,
  import: 'default',
});

/** A picture of the atelier by its file name (without .webp), if it is there. */
export function picture(name: string): string | undefined {
  return files[`./media/atelier/${name}.webp`];
}

/** A picture the page cannot do without. */
function needed(name: string): string {
  const url = picture(name);
  if (!url) throw new Error(`The atelier misses its picture "${name}".`);
  return url;
}

export const art = {
  cardCatalog: needed('card-catalog'),
  clothespin: needed('clothespin'),
  envelope: needed('envelope'),
  eraser: needed('eraser'),
  fineBrush: needed('fine-brush'),
  headphones: needed('headphones'),
  lamp: needed('lamp'),
  microphone: needed('microphone'),
  monaLisa: needed('mona-lisa'),
  mug: needed('mug'),
  notebook: needed('notebook'),
  paintBrush: needed('paint-brush'),
  pencilBig: needed('pencil-big'),
  pencilBlue: needed('pencil-blue'),
  pencilCoral: needed('pencil-coral'),
  pencilGold: needed('pencil-gold'),
  pencilGraphite: needed('pencil-graphite'),
  pencilTangerine: needed('pencil-tangerine'),
  personBaker: needed('person-baker'),
  personOrganiser: needed('person-organiser'),
  personStudent: needed('person-student'),
  personTeacher: needed('person-teacher'),
  personVolunteer: needed('person-volunteer'),
  phone: needed('phone'),
  pinBlue: needed('pin-blue'),
  pinCoral: needed('pin-coral'),
  pinGold: needed('pin-gold'),
  plane: needed('plane'),
  robot: needed('robot'),
  ruler: needed('ruler'),
  sharpener: needed('sharpener'),
  sketchbookCover: needed('sketchbook-cover'),
  sketchbookSpread: needed('sketchbook-spread'),
  stamp: needed('stamp'),
  stylus: needed('stylus'),
  tablet: needed('tablet'),
  washiCoral: needed('washi-coral'),
  washiGold: needed('washi-gold'),
  washiGreen: needed('washi-green'),
  washiKraft: needed('washi-kraft'),
} as const;

export const pins = [art.pinCoral, art.pinGold, art.pinBlue] as const;
export const washi = [art.washiCoral, art.washiGold, art.washiGreen, art.washiKraft] as const;
