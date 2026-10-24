import {
  Accessibility,
  Award,
  BookOpen,
  Briefcase,
  Cake,
  Calendar,
  Camera,
  Check,
  Clock,
  Code,
  Coffee,
  Globe,
  GraduationCap,
  Hammer,
  Handshake,
  Heart,
  House,
  Leaf,
  Lightbulb,
  Mail,
  MapPin,
  MessageCircle,
  Music,
  Palette,
  PawPrint,
  Phone,
  Rocket,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Truck,
  Users,
  Utensils,
} from 'lucide';

/** One drawing instruction of an icon: an SVG element and its attributes. */
type IconNode = readonly (readonly [
  string,
  Readonly<Record<string, string | number | undefined>>,
])[];

/**
 * The icons a site can show (from Lucide, ISC licence), by a short id. The list is fixed: a site
 * can only name one of these, so an icon can never carry markup of its own.
 */
const iconNodes = {
  accessibility: Accessibility,
  award: Award,
  book: BookOpen,
  briefcase: Briefcase,
  cake: Cake,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  clock: Clock,
  code: Code,
  coffee: Coffee,
  globe: Globe,
  graduation: GraduationCap,
  hammer: Hammer,
  handshake: Handshake,
  heart: Heart,
  home: House,
  leaf: Leaf,
  lightbulb: Lightbulb,
  mail: Mail,
  'map-pin': MapPin,
  message: MessageCircle,
  music: Music,
  palette: Palette,
  paw: PawPrint,
  phone: Phone,
  rocket: Rocket,
  shield: Shield,
  shop: ShoppingBag,
  sparkles: Sparkles,
  star: Star,
  sun: Sun,
  trophy: Trophy,
  truck: Truck,
  users: Users,
  food: Utensils,
} as const satisfies Record<string, IconNode>;

export type IconId = keyof typeof iconNodes;
export const iconIds = Object.keys(iconNodes) as [IconId, ...IconId[]];

/** Attribute values of the icons are fixed data; they are escaped all the same. */
const attr = (value: string | number) =>
  String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * An icon as inline SVG: it takes the colour of the text around it, is hidden from screen
 * readers (the words beside it say what it means) and never takes focus.
 */
export function iconSvg(id: IconId, className: string): string {
  const parts = (iconNodes[id] as IconNode)
    .map(([tag, attrs]) => {
      const list = Object.entries(attrs)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => ` ${name}="${attr(value!)}"`)
        .join('');
      return `<${tag}${list}/>`;
    })
    .join('');
  return (
    `<svg class="${attr(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${parts}</svg>`
  );
}
