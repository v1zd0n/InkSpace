import type { Purpose } from './buildSite';

type Question = readonly [key: string, bg: string, en: string];

const portfolio = [
  ['practice', 'Каква е професията или специалността ти?', 'What is your practice or specialty?'],
  [
    'work',
    'Кои проекти искаш да покажеш и каква беше ролята ти?',
    'Which projects should visitors see, and what did you do on each?',
  ],
  [
    'contact',
    'Как предпочиташ клиентите да се свържат с теб?',
    'How should prospective clients reach you?',
  ],
] as const;

export const templateBriefs: Record<
  Exclude<Purpose, 'blank'>,
  {
    questions: readonly Question[];
    subject: string;
    kit: string;
    entrance: 'lift' | 'pan' | 'scale';
  }
> = {
  portfolio: {
    questions: portfolio,
    subject:
      'Art-directed studio still life evoking the creator’s practice, bold negative space and tactile materials',
    kit: 'papercut',
    entrance: 'scale',
  },
  personal: {
    questions: portfolio,
    subject:
      'Personal visual portrait through objects, environment and creative practice, without inventing a likeness',
    kit: 'gouache',
    entrance: 'scale',
  },
  blog: {
    questions: [
      ['audience', 'За кого пишеш?', 'Who are you writing for?'],
      ['topics', 'Кои са основните рубрики?', 'What topics will you cover?'],
      ['firstPost', 'Какво разказва първата водеща публикация?', 'What is the lead story about?'],
    ],
    subject:
      'Striking editorial cover illustration with a clear focal subject related to the lead story',
    kit: 'riso',
    entrance: 'lift',
  },
  business: {
    questions: [
      [
        'services',
        'Какви услуги предлагаш и в кой район?',
        'What services do you offer and in which area?',
      ],
      [
        'proof',
        'Какъв реален пример за работата ти може да покажем?',
        'What real example of your work can visitors see?',
      ],
      [
        'action',
        'Клиентите да изпращат запитване или да правят резервация?',
        'Should customers request a quote or make a booking?',
      ],
    ],
    subject:
      'Sophisticated visual of the materials, process and environment of this business, composed like an editorial campaign',
    kit: 'flat',
    entrance: 'pan',
  },
  organisation: {
    questions: [
      ['cause', 'Каква кауза подкрепяш?', 'What cause do you support?'],
      [
        'outcome',
        'Кои измерими резултати или инициативи да покажем?',
        'Which measurable results or initiatives should visitors see?',
      ],
      ['participation', 'Как може човек да се включи?', 'How can people get involved?'],
    ],
    subject:
      'Layered paper illustration of people working toward the cause, with clear inclusive visual storytelling',
    kit: 'papercut',
    entrance: 'lift',
  },
  event: {
    questions: [
      [
        'dates',
        'Кога е събитието? Включи часова зона.',
        'When is the event? Include its time zone.',
      ],
      ['venue', 'Къде ще се проведе?', 'Where will it take place?'],
      ['start', 'Начало за брояча (по избор, ISO 8601)', 'Countdown start (optional, ISO 8601)'],
      [
        'programme',
        'Кои са основните събития и лектори в програмата?',
        'What are the key sessions and speakers?',
      ],
      ['registration', 'Как се записват участниците?', 'How can attendees register?'],
    ],
    subject:
      'High-contrast event poster artwork with a bold central motif, vivid graphic shapes and an animated festival atmosphere, without lettering',
    kit: 'riso',
    entrance: 'scale',
  },
  shop: {
    questions: [
      ['brand', 'Какво отличава бранда ти?', 'What is distinctive about your brand?'],
      [
        'products',
        'Кои физически или дигитални продукти и категории предлагаш?',
        'What physical or digital products and collections do you offer?',
      ],
      [
        'look',
        'Какви цветове и усещане искаш за витрината?',
        'What colours and mood should the storefront use?',
      ],
    ],
    subject:
      'A polished brand campaign backdrop inspired by the shop brief, with sculptural materials and room for overlaid type. Generic decor only, no merchandise, logos or lettering',
    kit: 'papercut',
    entrance: 'pan',
  },
};
