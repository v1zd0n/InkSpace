/**
 * The pictures of the atelier: objects on a designer's desk, cut out of their sheets with the same
 * soft shadow (media/atelier). Every one is decoration – the page says everything in words – so
 * they are shown with an empty alt. The desk and cork textures are tiles used from landing.css.
 */
import cardCatalog from './media/atelier/card-catalog.webp';
import clothespin from './media/atelier/clothespin.webp';
import envelope from './media/atelier/envelope.webp';
import eraser from './media/atelier/eraser.webp';
import fineBrush from './media/atelier/fine-brush.webp';
import headphones from './media/atelier/headphones.webp';
import lamp from './media/atelier/lamp.webp';
import microphone from './media/atelier/microphone.webp';
import monaLisa from './media/atelier/mona-lisa.webp';
import mug from './media/atelier/mug.webp';
import notebook from './media/atelier/notebook.webp';
import paintBrush from './media/atelier/paint-brush.webp';
import pencilBig from './media/atelier/pencil-big.webp';
import pencilBlue from './media/atelier/pencil-blue.webp';
import pencilCoral from './media/atelier/pencil-coral.webp';
import pencilGold from './media/atelier/pencil-gold.webp';
import pencilGraphite from './media/atelier/pencil-graphite.webp';
import pencilTangerine from './media/atelier/pencil-tangerine.webp';
import personBaker from './media/atelier/person-baker.webp';
import personOrganiser from './media/atelier/person-organiser.webp';
import personStudent from './media/atelier/person-student.webp';
import personTeacher from './media/atelier/person-teacher.webp';
import personVolunteer from './media/atelier/person-volunteer.webp';
import phone from './media/atelier/phone.webp';
import pinBlue from './media/atelier/pin-blue.webp';
import pinCoral from './media/atelier/pin-coral.webp';
import pinGold from './media/atelier/pin-gold.webp';
import plane from './media/atelier/plane.webp';
import robot from './media/atelier/robot.webp';
import ruler from './media/atelier/ruler.webp';
import sharpener from './media/atelier/sharpener.webp';
import sketchbookCover from './media/atelier/sketchbook-cover.webp';
import sketchbookSpread from './media/atelier/sketchbook-spread.webp';
import stamp from './media/atelier/stamp.webp';
import stylus from './media/atelier/stylus.webp';
import tablet from './media/atelier/tablet.webp';
import washiCoral from './media/atelier/washi-coral.webp';
import washiGold from './media/atelier/washi-gold.webp';
import washiGreen from './media/atelier/washi-green.webp';
import washiKraft from './media/atelier/washi-kraft.webp';

export const art = {
  cardCatalog,
  clothespin,
  envelope,
  eraser,
  fineBrush,
  headphones,
  lamp,
  microphone,
  monaLisa,
  mug,
  notebook,
  paintBrush,
  pencilBig,
  pencilBlue,
  pencilCoral,
  pencilGold,
  pencilGraphite,
  pencilTangerine,
  personBaker,
  personOrganiser,
  personStudent,
  personTeacher,
  personVolunteer,
  phone,
  pinBlue,
  pinCoral,
  pinGold,
  plane,
  robot,
  ruler,
  sharpener,
  sketchbookCover,
  sketchbookSpread,
  stamp,
  stylus,
  tablet,
  washiCoral,
  washiGold,
  washiGreen,
  washiKraft,
} as const;

export const pins = [art.pinCoral, art.pinGold, art.pinBlue] as const;
export const washi = [art.washiCoral, art.washiGold, art.washiGreen, art.washiKraft] as const;
