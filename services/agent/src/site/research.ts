import { z } from 'zod';

import type { PlannedSection } from './plan.js';

export interface ResearchSource {
  title: string;
  url: string;
}

const searchResults = z.object({
  pages: z.array(z.object({ key: z.string(), title: z.string(), excerpt: z.string() })),
});

/** Only the public topic from the brief goes to the encyclopaedia, with a short deadline. */
export async function researchTopic(topic: string, language: 'bg' | 'en', send: typeof fetch) {
  const url = new URL(`https://${language}.wikipedia.org/w/rest.php/v1/search/page`);
  url.search = new URLSearchParams({ q: topic, limit: '5' }).toString();
  try {
    const response = await send(url, {
      headers: { 'User-Agent': 'InkSpace/0.2 (https://github.com/v1zd0n/InkSpace)' },
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    if (!response.ok) return [];
    const { pages } = searchResults.parse(await response.json());
    return pages.slice(0, 5).map(({ key, title, excerpt }) => ({
      title: title.slice(0, 60),
      url: `${url.origin}/wiki/${encodeURIComponent(key)}`,
      excerpt: excerpt.replace(/<[^>]*>/g, '').slice(0, 320),
    }));
  } catch {
    return [];
  }
}

export function isTarnovoGuide(request: string): boolean {
  return (
    /(?:търново|t[au]rnovo)/iu.test(request) &&
    /(?:забележителност|туриз|пътеводител|attractions|landmarks|travel guide|sightseeing)/iu.test(
      request,
    )
  );
}

/** Stable facts and a usable editorial outline even when live search or copy fails. */
export function tarnovoGuide(language: 'bg' | 'en') {
  const bg = language === 'bg';
  const place = bg ? 'Велико Търново' : 'Veliko Tarnovo';
  const sources: ResearchSource[] = [
    {
      title: bg ? 'Забележителности на Велико Търново' : 'Veliko Tarnovo sightseeing',
      url: 'https://veliko-tarnovo.net/dir/english/sightseeing',
    },
    {
      title: bg ? 'Регионален исторически музей' : 'Regional Museum of History',
      url: 'https://tickets.museumvt.com/' + language,
    },
  ];
  const sights = bg
    ? [
        {
          title: 'Царевец',
          text: 'Средновековната крепост пази останките на царския дворец и патриаршеския комплекс.',
        },
        {
          title: 'Трапезица',
          text: 'На укрепения хълм срещу Царевец се виждат останки от средновековни църкви.',
        },
        { title: 'Св. 40 мъченици', text: 'Историческият храм се намира в подножието на Царевец.' },
      ]
    : [
        {
          title: 'Tsarevets',
          text: 'The medieval fortress preserves the remains of the royal palace and patriarchal complex.',
        },
        {
          title: 'Trapezitsa',
          text: 'The fortified hill across from Tsarevets contains remains of medieval churches.',
        },
        { title: 'Holy Forty Martyrs Church', text: 'The historic church stands below Tsarevets.' },
      ];
  const craft = bg
    ? 'Самоводската чаршия е историческият пазар и улица на занаятите. Тя показва друга страна на града след крепостите и църквите.'
    : 'Samovodska Charshiya is the historic market and craft street, a different side of town from the fortresses and churches.';
  const sections: PlannedSection[] = [
    {
      key: 'fortresses',
      pattern: 'services',
      content: { title: bg ? 'Крепости и храмове' : 'Fortresses and churches', items: sights },
    },
    {
      key: 'crafts',
      pattern: 'story',
      content: {
        title: bg ? 'Самоводската чаршия' : 'Samovodska Charshiya',
        paragraphs: [craft],
        picture: 'none',
      },
    },
    {
      key: 'museums',
      pattern: 'services',
      content: {
        title: bg ? 'Музеи във Велико Търново' : 'Museums in Veliko Tarnovo',
        items: bg
          ? [
              {
                title: 'Археологически музей',
                text: 'Експозицията за столичния период допълва разходката из средновековните крепости.',
              },
              {
                title: 'Царевград Търнов',
                text: 'Мултимедийният център до Царевец представя живота в средновековния Търновград.',
              },
            ]
          : [
              {
                title: 'Archaeological Museum',
                text: 'The exhibition on the medieval capital puts the fortresses in context.',
              },
              {
                title: 'Tsarevgrad Tarnov',
                text: 'The multimedia centre near Tsarevets portrays life in the medieval city.',
              },
            ],
      },
    },
    {
      key: 'walk',
      pattern: 'steps',
      content: {
        title: bg ? 'Идея за първа разходка' : 'A first visit',
        items: bg
          ? [
              {
                title: 'Започни от Царевец',
                text: 'Отдели време за крепостта и патриаршеския комплекс.',
              },
              {
                title: 'Слез към Асенова махала',
                text: 'Включи храма „Св. 40 мъченици“ под крепостта.',
              },
              {
                title: 'Продължи към чаршията',
                text: 'Завърши с разходка по улицата на занаятите.',
              },
            ]
          : [
              {
                title: 'Start at Tsarevets',
                text: 'Allow time for the fortress and patriarchal complex.',
              },
              {
                title: 'Visit the Asen district',
                text: 'Add the Holy Forty Martyrs Church below the fortress.',
              },
              { title: 'Finish at the market', text: 'Walk through the historic craft street.' },
            ],
      },
    },
    {
      key: 'visit',
      pattern: 'faq',
      content: {
        title: bg ? 'Преди посещение' : 'Before you visit',
        items: bg
          ? [
              {
                q: 'Къде да проверя работното време?',
                a: 'В актуалния каталог на Регионалния исторически музей, посочен в източниците.',
              },
              {
                q: 'Какво да добавя към крепостите?',
                a: 'Избери музей за историята на града или Самоводската чаршия за разходка сред занаятчийските работилници.',
              },
            ]
          : [
              {
                q: 'Where can I check opening hours?',
                a: 'Use the Regional Museum of History listing linked under Sources.',
              },
              {
                q: 'What can I see beyond the fortresses?',
                a: 'Choose a museum for more history or visit the craft workshops of Samovodska Charshiya.',
              },
            ],
      },
    },
  ];
  const facts = [...sights.map(({ title, text }) => `${title}: ${text}`), craft];
  return { place, sections, sources, facts };
}
