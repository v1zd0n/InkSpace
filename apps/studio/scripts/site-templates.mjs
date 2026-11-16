// Writes the five templates of the wizard (src/wizard/templates/*.json) from short descriptions:
// `pnpm --filter @ssb/studio templates`. Change the templates here, not in the JSON files.
//
// What the wizard relies on: the ids in `sections` (the parts people may leave out), the
// anchors the menu links to, the block `photo` (the picture from the wizard, which takes the
// place of `hero-art`), the section `contact` with its form, and {{name}}, {{about}} and
// {{year}} in the texts. A card fills its column, so it always stands alone in one.
import { writeFileSync } from 'node:fs';

const folder = new URL('../src/wizard/templates/', import.meta.url);

const style = (base = {}, more = {}) => {
  const all = { base, ...more };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => Object.keys(value).length));
};
const b = (id, type, props, children = [], blockStyle = {}) => ({
  id,
  type,
  props,
  style: blockStyle,
  children,
});

const h = (id, text, level = 2) => b(id, 'heading', { text, level });
const p = (id, text, base = {}) => b(id, 'text', { text }, [], style(base));
const lead = (id, text) => p(id, text, { fontSize: 'lg' });
const tag = (id, text) => p(id, text, { fontSize: 'sm', fontWeight: 'bold' });
const button = (id, label, href, variant = 'primary') =>
  b(id, 'button', { label, href, variant, newTab: false });
const line = (id, look = 'short') => b(id, 'divider', { look });
const card = (id, children, variant = 'outlined') => b(id, 'card', { variant }, children);
const feature = (id, icon, title, text, level = 3, layout = 'stacked') =>
  b(id, 'feature', { icon, title, text, level, layout });
const stats = (id, items) => b(id, 'stats', { items });
/** Room between a part's words and the cards or numbers under them. */
const gap = (id, size = 'sm') => b(id, 'spacer', { size });
const faq = (id, items) => b(id, 'faq', { items });
const quote = (id, text, author, role) =>
  b(id, 'quote', { text, author, ...(role ? { role } : {}) });
/** A hand-drawn picture: decoration, drawn in as the page opens or while scrolling. */
const art = (id, picture, motion = 'scroll', maxWidth) =>
  b(
    id,
    'illustration',
    { art: picture, motion, decorative: true, alt: '' },
    [],
    style(maxWidth ? { maxWidth } : {}),
  );
const photo = () =>
  b('photo', 'image', { src: '', alt: '', decorative: false }, [], {
    base: { borderRadius: 'token:radius-md' },
  });

const column = (id, span, children) =>
  b(id, 'column', {}, children, { base: { span }, tablet: { span: span === 4 ? 6 : 12 } });
const row = (id, children) =>
  b(id, 'columns', {}, children, {
    base: { gap: 'token:space-6' },
    tablet: { gap: 'token:space-4' },
    mobile: { gap: 'token:space-4' },
  });
const section = (id, label, anchor, children, { tone = 'plain', height, motion } = {}) =>
  b(
    id,
    'section',
    {
      label,
      ...(anchor ? { anchor } : {}),
      tone,
      ...(height ? { height } : {}),
      ...(motion ? { motion } : {}),
    },
    children,
    {
      base: { paddingBlock: 'token:space-9', paddingInline: 'token:space-7' },
      mobile: { paddingBlock: 'token:space-7', paddingInline: 'token:space-4' },
    },
  );
/** Every part after the first rises softly into view while scrolling. */
const part = (id, label, anchor, children, tone = 'plain') =>
  section(id, label, anchor, children, { tone, motion: 'rise' });

/** The first part: the name, the words about the site, two ways on and a drawing (or photo). */
const hero = ({ tone = 'soft', eyebrow, primary, secondary, picture }) =>
  section(
    'hero',
    'Начало',
    null,
    [
      row('hero-layout', [
        column('hero-intro', 7, [
          tag('hero-eyebrow', eyebrow),
          h('hero-title', '{{name}}', 1),
          lead('hero-text', '{{about}}'),
          button('hero-button', ...primary),
          button('hero-more', ...secondary, 'secondary'),
        ]),
        column('hero-aside', 5, [art('hero-art', picture, 'appear'), photo()]),
      ]),
    ],
    { tone, height: 'tall' },
  );

/** The contact form in a box of the page's colour, beside a few words and a drawing. */
const contact = ({ title, text, submit, picture, tone = 'plain' }) => {
  const fields = column('contact-fields', 7, [
    b('contact-form', 'contact-form', { submitLabel: submit }),
  ]);
  fields.style = {
    base: { span: 7, padding: 'token:space-6', backgroundColor: 'token:background' },
    tablet: { span: 12 },
    mobile: { padding: 'token:space-4' },
  };
  return part(
    'contact',
    'Контакти',
    'kontakti',
    [
      row('contact-layout', [
        column('contact-intro', 5, [
          tag('contact-eyebrow', 'ДА ПОГОВОРИМ'),
          h('contact-title', title),
          p('contact-text', text),
          art('contact-art', picture, 'scroll', 'narrow'),
        ]),
        fields,
      ]),
    ],
    tone,
  );
};

const menu = (links) =>
  b('menu', 'navigation', {
    brand: '{{name}}',
    links: ['Начало | #main', ...links, 'Контакти | #kontakti'].join('\n'),
  });
const footer = () => b('footer', 'footer', { text: '© {{year}} {{name}}' });

function save(id, palette, sections, links, parts) {
  const template = { id, palette, sections, blocks: [menu(links), ...parts, footer()] };
  writeFileSync(new URL(`${id}.json`, folder), `${JSON.stringify(template, null, 2)}\n`);
}

save(
  'blog',
  'elegant',
  ['posts', 'about'],
  ['Статии | #statii', 'За мен | #za-men'],
  [
    hero({
      eyebrow: 'ЛИЧЕН ЖУРНАЛ / ИСТОРИИ И ИДЕИ',
      primary: ['Към статиите', '#statii'],
      secondary: ['Кой пише тук', '#za-men'],
      picture: 'notebook',
    }),
    part('posts', 'Статии', 'statii', [
      tag('posts-eyebrow', 'ОТ ЖУРНАЛА'),
      h('posts-title', 'Истории за свободното време'),
      p('posts-intro', 'Малко любопитство. Нова гледна точка. Нещо за размисъл.'),
      gap('posts-space'),
      row('posts-row', [
        column('posts-row-1', 4, [
          card('post-1', [
            tag('post-1-category', 'НАБЛЮДЕНИЯ'),
            h('post-1-title', 'Красотата на обикновените дни', 3),
            p(
              'post-1-text',
              'Една разходка без посока, разговор на прага и светлината в края на деня. Понякога най-добрите истории са точно до нас.',
            ),
          ]),
        ]),
        column('posts-row-2', 4, [
          card(
            'post-2',
            [
              tag('post-2-category', 'ИДЕИ'),
              h('post-2-title', 'Да оставим място за новото', 3),
              p(
                'post-2-text',
                'За малките промени, които ни помагат да виждаме познатото по различен начин, и смелостта да опитаме нещо за първи път.',
              ),
            ],
            'tinted',
          ),
        ]),
        column('posts-row-3', 4, [
          card('post-3', [
            tag('post-3-category', 'ХОРА И МЕСТА'),
            h('post-3-title', 'По пътя се срещат истории', 3),
            p(
              'post-3-text',
              'Има места, които помним заради хората им. И хора, които ни показват света от съвсем друга страна.',
            ),
          ]),
        ]),
      ]),
    ]),
    part(
      'thought',
      'Мисъл',
      null,
      [
        quote(
          'thought-quote',
          'Пиша, за да запомня малките неща, които иначе биха се изгубили между два забързани дни.',
          '{{name}}',
        ),
      ],
      'brand',
    ),
    part(
      'about',
      'За мен',
      'za-men',
      [
        row('about-layout', [
          column('about-picture', 5, [art('about-art', 'coffee')]),
          column('about-story', 7, [
            tag('about-eyebrow', 'ЧОВЕКЪТ ЗАД ДУМИТЕ'),
            h('about-title', 'Здравейте. Радвам се, че сте тук.'),
            lead(
              'about-text',
              'Обичам бавните сутрини, дългите разходки и разговорите, след които светът изглежда малко по-различен.\n\nТова е моето място за истории, въпроси и малки открития. Ако някоя тема ви е близка, ще се радвам да я продължим заедно.',
            ),
          ]),
        ]),
      ],
      'soft',
    ),
    contact({
      title: 'Всяка добра история започва с разговор.',
      text: 'Имате въпрос, идея за тема или просто искате да кажете здравей? Пишете ми.',
      submit: 'Изпрати писмото',
      picture: 'paper-plane',
    }),
  ],
);

save(
  'portfolio',
  'night',
  ['works', 'skills', 'reviews'],
  ['Проекти | #proekti', 'Умения | #umenia', 'Отзиви | #otzivi'],
  [
    hero({
      tone: 'plain',
      eyebrow: 'ИДЕИ. ДИЗАЙН. ИЗПЪЛНЕНИЕ.',
      primary: ['Разгледайте проектите', '#proekti'],
      secondary: ['Да създадем нещо заедно', '#kontakti'],
      picture: 'easel',
    }),
    part('works', 'Проекти', 'proekti', [
      tag('works-eyebrow', 'ИЗБРАНА РАБОТА'),
      h('works-title', 'Проекти с идея и характер'),
      p('works-intro', 'Различни задачи. Един и същ стремеж към смислен резултат.'),
      gap('works-space'),
      row('works-row', [
        column('works-row-1', 4, [
          card('work-1', [
            tag('work-1-category', '01 / ВИЗУАЛНА ИДЕНТИЧНОСТ'),
            feature(
              'work-1-feature',
              'palette',
              'Студио „Форма“',
              'Отличим визуален език, който свързва марката, нейната история и хората зад нея.',
            ),
            line('work-1-rule', 'dots'),
            p('work-1-detail', 'Концепция · Цветове · Типография', { fontSize: 'sm' }),
          ]),
        ]),
        column('works-row-2', 4, [
          card(
            'work-2',
            [
              tag('work-2-category', '02 / ДИГИТАЛНО ПРЕЖИВЯВАНЕ'),
              feature(
                'work-2-feature',
                'globe',
                'Журнал „Бавно“',
                'Спокойно и подредено място за истории, създадено с мисъл за удобното четене.',
              ),
              line('work-2-rule', 'dots'),
              p('work-2-detail', 'Структура · Интерфейс · Реализация', { fontSize: 'sm' }),
            ],
            'tinted',
          ),
        ]),
        column('works-row-3', 4, [
          card('work-3', [
            tag('work-3-category', '03 / КРЕАТИВНА КОНЦЕПЦИЯ'),
            feature(
              'work-3-feature',
              'camera',
              'Градски истории',
              'Фотографска поредица, която открива любопитното в познатите места.',
            ),
            line('work-3-rule', 'dots'),
            p('work-3-detail', 'Проучване · Снимки · Послание', { fontSize: 'sm' }),
          ]),
        ]),
      ]),
    ]),
    part(
      'skills',
      'Умения',
      'umenia',
      [
        tag('skills-eyebrow', 'КАК РАБОТЯ'),
        h('skills-title', 'Мисъл преди форма. Детайл след детайл.'),
        gap('skills-space'),
        row('skills-row', [
          column('skills-1', 4, [
            feature(
              'skill-1',
              'lightbulb',
              'Откривам посоката',
              'Започвам с въпроси, проучване и ясно разбиране на задачата.',
            ),
          ]),
          column('skills-2', 4, [
            feature(
              'skill-2',
              'palette',
              'Оформям идеята',
              'Превръщам посоката в последователна, разпознаваема визия.',
            ),
          ]),
          column('skills-3', 4, [
            feature(
              'skill-3',
              'check',
              'Довършвам внимателно',
              'Проверявам как работят детайлите и как се усеща цялото.',
            ),
          ]),
        ]),
        line('skills-rule', 'wave'),
        // Numbers straight in a section would lose its centring (their own margin wins).
        row('skills-numbers-row', [
          column('skills-numbers-column', 12, [
            stats(
              'skills-numbers',
              '8 | години опит\n40+ | завършени проекта\n12 | екипа, с които работя',
            ),
          ]),
        ]),
      ],
      'soft',
    ),
    part('reviews', 'Отзиви', 'otzivi', [
      row('reviews-layout', [
        column('reviews-words', 8, [
          tag('reviews-eyebrow', 'КАКВО КАЗВАТ ЗА РАБОТАТА'),
          quote(
            'reviews-quote',
            'Работата вървеше леко, а резултатът се оказа по-добър, отколкото си го представяхме.',
            'Мария Петрова',
            'Студио „Форма“',
          ),
        ]),
        column('reviews-picture', 4, [art('reviews-art', 'sparkles', 'scroll', 'narrow')]),
      ]),
    ]),
    contact({
      title: 'Следващият проект може да е вашият.',
      text: 'Разкажете ми какво искате да създадете, за кого е и каква промяна искате да постигнете.',
      submit: 'Обсъдете проект',
      picture: 'envelope',
      tone: 'soft',
    }),
  ],
);

save(
  'business',
  'classic',
  ['services', 'about', 'hours', 'faq'],
  ['Услуги | #uslugi', 'За нас | #za-nas', 'Работно време | #rabotno-vreme', 'Въпроси | #vaprosi'],
  [
    hero({
      eyebrow: 'МАЛЪК ЕКИП. ЛИЧНО ОТНОШЕНИЕ.',
      primary: ['Вижте услугите ни', '#uslugi'],
      secondary: ['Направете запитване', '#kontakti'],
      picture: 'shop',
    }),
    part('services', 'Услуги', 'uslugi', [
      tag('services-eyebrow', 'С КАКВО МОЖЕМ ДА ПОМОГНЕМ'),
      h('services-title', 'Решения за вашите нужди'),
      p(
        'services-intro',
        'От първия въпрос до завършената работа — с ясен план и открита комуникация.',
      ),
      gap('services-space'),
      row('services-row', [
        column('services-1', 4, [
          card('service-1', [
            feature(
              'service-1-feature',
              'message',
              'Консултация',
              'Обсъждаме задачата, възможните подходи и следващите стъпки, за да вземете информирано решение.',
            ),
            button('service-1-button', 'Попитайте за консултация', '#kontakti', 'secondary'),
          ]),
        ]),
        column('services-2', 4, [
          card(
            'service-2',
            [
              feature(
                'service-2-feature',
                'hammer',
                'Индивидуално решение',
                'Подготвяме предложение според вашите изисквания, с ясно описан обхват на работата.',
              ),
              button('service-2-button', 'Обсъдете вашата идея', '#kontakti'),
            ],
            'tinted',
          ),
        ]),
        column('services-3', 4, [
          card('service-3', [
            feature(
              'service-3-feature',
              'shield',
              'Поддръжка и грижа',
              'Помагаме и след изпълнението, когато имате въпрос или се появи нова потребност.',
            ),
            button('service-3-button', 'Свържете се с нас', '#kontakti', 'secondary'),
          ]),
        ]),
      ]),
    ]),
    part(
      'about',
      'За нас',
      'za-nas',
      [
        row('about-layout', [
          column('about-intro', 7, [
            tag('about-eyebrow', 'ХОРАТА ЗАД РАБОТАТА'),
            h('about-title', 'Правим нещата с внимание.'),
            lead(
              'about-text',
              'Започнахме малко, с няколко верни клиенти. Растем бавно, защото всеки човек, който ни се довери, заслужава цялото ни внимание.',
            ),
            gap('about-space'),
            stats('about-numbers', '12 | години опит\n800+ | доволни клиенти\n24 ч | за отговор'),
          ]),
          column('about-picture', 5, [art('about-art', 'plant', 'scroll', 'narrow')]),
        ]),
        gap('about-values-space', 'md'),
        row('about-values', [
          column('about-value-1-column', 6, [
            feature(
              'about-value-1',
              'check',
              'Ясни уговорки',
              'Знаете какво включва работата и как ще протече.',
              3,
              'beside',
            ),
          ]),
          column('about-value-2-column', 6, [
            feature(
              'about-value-2',
              'users',
              'Личен контакт',
              'Говорите с хората, които се грижат за вашата задача.',
              3,
              'beside',
            ),
          ]),
        ]),
      ],
      'brand',
    ),
    part(
      'hours',
      'Работно време',
      'rabotno-vreme',
      [
        row('hours-layout', [
          column('hours-heading', 6, [
            tag('hours-eyebrow', 'ПЛАНИРАЙТЕ ПОСЕЩЕНИЕ'),
            h('hours-title', 'Кога можете да ни намерите'),
            p('hours-note', 'За среща извън посочените часове ни пишете предварително.'),
            button('hours-button', 'Уговорете среща', '#kontakti', 'secondary'),
          ]),
          column('hours-details', 6, [
            card(
              'hours-card',
              [
                feature(
                  'hours-feature',
                  'clock',
                  'Работно време',
                  'Заповядайте, когато ви е удобно.',
                  3,
                  'beside',
                ),
                p(
                  'hours-days',
                  'Понеделник – петък: 09:00 – 18:00\nСъбота: с предварителна уговорка\nНеделя: почивен ден',
                ),
                line('hours-rule', 'dots'),
                feature(
                  'hours-address',
                  'map-pin',
                  'Адрес',
                  'ул. „Примерна“ 1, вашият град',
                  3,
                  'beside',
                ),
              ],
              'raised',
            ),
          ]),
        ]),
      ],
      'soft',
    ),
    part('faq', 'Въпроси', 'vaprosi', [
      tag('faq-eyebrow', 'ЧЕСТО НИ ПИТАТ'),
      h('faq-title', 'Отговори на въпросите, които чуваме най-често'),
      faq(
        'faq-items',
        [
          'Колко струва една услуга? | Цената зависи от обема на работата. След кратък разговор ще получите ясно предложение, без скрити разходи.',
          'Колко бързо отговаряте? | Обикновено в рамките на един работен ден, често и по-рано.',
          'Работите ли с фирми и с хора? | Да. Помагаме и на хора, и на малки и големи фирми.',
        ].join('\n'),
      ),
    ]),
    contact({
      title: 'Нека намерим подходящото решение.',
      text: 'Разкажете от какво имате нужда. Добавете удобен начин да се свържем с вас и детайлите, които са важни за задачата.',
      submit: 'Изпрати запитването',
      picture: 'envelope',
      tone: 'soft',
    }),
  ],
);

save(
  'organisation',
  'nature',
  ['mission', 'activities', 'join'],
  ['Мисия | #misia', 'Дейности | #deynosti', 'Включете се | #vklyuchete-se'],
  [
    hero({
      eyebrow: 'ХОРА, ОБЕДИНЕНИ ОТ СМИСЪЛ.',
      primary: ['Открийте нашата мисия', '#misia'],
      secondary: ['Включете се', '#vklyuchete-se'],
      picture: 'people',
    }),
    part('mission', 'Мисия', 'misia', [
      row('mission-layout', [
        column('mission-heading', 5, [
          tag('mission-eyebrow', 'ЗАЩО СЪЩЕСТВУВАМЕ'),
          h('mission-title', 'Промяната започва близо до нас.'),
          line('mission-rule', 'wave'),
          art('mission-art', 'plant', 'scroll', 'narrow'),
        ]),
        column('mission-story', 7, [
          lead(
            'mission-text',
            'Вярваме в отговорното действие и в силата на общността. Работим открито, учим се един от друг и търсим устойчиви решения.\n\nВсичко започна от няколко души и една обща идея. Днес сме много повече, но правим нещата по същия начин: заедно и с грижа.',
          ),
          gap('mission-space'),
          stats('mission-numbers', '120+ | доброволци\n35 | инициативи\n8 | години заедно'),
        ]),
      ]),
    ]),
    part(
      'activities',
      'Дейности',
      'deynosti',
      [
        tag('activities-eyebrow', 'ОТ ИДЕЯ КЪМ ДЕЙСТВИЕ'),
        h('activities-title', 'Така даваме живот на мисията си'),
        gap('activities-space'),
        row('activities-row', [
          column('activity-1-column', 4, [
            card(
              'activity-1',
              [
                feature(
                  'activity-1-feature',
                  'heart',
                  'Подкрепа на общността',
                  'Създаваме пространство, в което хората могат да получат подкрепа и да споделят опит.',
                ),
              ],
              'raised',
            ),
          ]),
          column('activity-2-column', 4, [
            card(
              'activity-2',
              [
                feature(
                  'activity-2-feature',
                  'graduation',
                  'Знания и умения',
                  'Организираме срещи и занимания, които помагат на идеите да се превърнат в практика.',
                ),
              ],
              'raised',
            ),
          ]),
          column('activity-3-column', 4, [
            card(
              'activity-3',
              [
                feature(
                  'activity-3-feature',
                  'leaf',
                  'Смислени инициативи',
                  'Работим с партньори и доброволци по конкретни задачи с дългосрочна полза.',
                ),
              ],
              'raised',
            ),
          ]),
        ]),
      ],
      'soft',
    ),
    part('join', 'Включете се', 'vklyuchete-se', [
      tag('join-eyebrow', 'ВАШЕТО МЯСТО Е ТУК'),
      h('join-title', 'Има повече от един начин да помогнете.'),
      p('join-intro', 'Всяко умение, идея и отделен час могат да бъдат начало на нещо добро.'),
      gap('join-space'),
      row('join-row', [
        column('join-volunteer-column', 6, [
          card('join-volunteer', [
            feature(
              'join-volunteer-feature',
              'users',
              'Станете доброволец',
              'Споделете с какво бихте искали да се включите и кога имате възможност.',
            ),
            button('join-volunteer-button', 'Искам да помогна', '#kontakti'),
          ]),
        ]),
        column('join-partner-column', 6, [
          card('join-partner', [
            feature(
              'join-partner-feature',
              'handshake',
              'Бъдете партньор',
              'Обединете усилия с нас чрез знания, ресурси или обща инициатива.',
            ),
            button('join-partner-button', 'Предложете партньорство', '#kontakti', 'secondary'),
          ]),
        ]),
      ]),
      gap('join-quote-space', 'md'),
      quote(
        'join-quote',
        'Дойдох да помогна за един ден. Останах, защото тук намерих хора, с които искам да правя добро.',
        'Елена',
        'доброволка',
      ),
    ]),
    contact({
      title: 'Нека направим следващата крачка заедно.',
      text: 'Пишете ни за доброволчество, партньорство или въпрос, свързан с нашата работа.',
      submit: 'Свържете се с екипа',
      picture: 'envelope',
      tone: 'soft',
    }),
  ],
);

save(
  'event',
  'bold',
  ['programme', 'place', 'faq'],
  ['Програма | #programa', 'Място | #myasto', 'Въпроси | #vaprosi'],
  [
    hero({
      tone: 'dark',
      eyebrow: 'ЕДНА СРЕЩА. МНОГО НОВИ ИДЕИ.',
      primary: ['Разгледайте програмата', '#programa'],
      secondary: ['Попитайте организаторите', '#kontakti'],
      picture: 'balloons',
    }),
    part('programme', 'Програма', 'programa', [
      tag('programme-eyebrow', 'КАКВО ВИ ОЧАКВА'),
      h('programme-title', 'От първото здравей до новите идеи'),
      p('programme-intro', 'Време за вдъхновение, разговори и активно участие.'),
      gap('programme-space'),
      row('programme-row', [
        column('programme-1-column', 4, [
          card('programme-1', [
            tag('programme-1-number', '10:00 / НАЧАЛО'),
            feature(
              'programme-1-feature',
              'coffee',
              'Добре дошли',
              'Срещаме се, запознаваме се с темата и даваме начало на деня.',
            ),
          ]),
        ]),
        column('programme-2-column', 4, [
          card(
            'programme-2',
            [
              tag('programme-2-number', '11:30 / ВДЪХНОВЕНИЕ'),
              feature(
                'programme-2-feature',
                'lightbulb',
                'Идеи и разговори',
                'Споделяме опит, задаваме въпроси и поглеждаме темата от различни страни.',
              ),
            ],
            'tinted',
          ),
        ]),
        column('programme-3-column', 4, [
          card('programme-3', [
            tag('programme-3-number', '15:00 / УЧАСТИЕ'),
            feature(
              'programme-3-feature',
              'users',
              'Създаваме заедно',
              'Включваме се в обща дейност и продължаваме разговора с нови познанства.',
            ),
          ]),
        ]),
      ]),
    ]),
    part(
      'place',
      'Място',
      'myasto',
      [
        row('place-layout', [
          column('place-intro', 6, [
            tag('place-eyebrow', 'КЪДЕ СЕ СРЕЩАМЕ'),
            h('place-title', 'Добрите срещи имат свое място.'),
            p(
              'place-intro-text',
              'Тук ще споделим точния адрес, датата и началния час на събитието. Свържете се с нас, ако искате да получите подробности.',
            ),
            button('place-contact', 'Поискайте информация', '#kontakti'),
            art('place-art', 'calendar', 'scroll', 'narrow'),
          ]),
          column('place-details', 6, [
            card(
              'place-card',
              [
                feature(
                  'place-address',
                  'map-pin',
                  'Локация и достъп',
                  'Подробности за мястото, транспорта и възможностите за достъп ще бъдат обявени тук.',
                  3,
                  'beside',
                ),
                feature(
                  'place-time',
                  'calendar',
                  'Дата и начален час',
                  'Ще публикуваме потвърдената дата и часовете на отделните части от програмата.',
                  3,
                  'beside',
                ),
              ],
              'raised',
            ),
          ]),
        ]),
      ],
      'soft',
    ),
    part('faq', 'Въпроси', 'vaprosi', [
      row('faq-layout', [
        column('faq-words', 8, [
          tag('faq-eyebrow', 'ПРЕДИ ДА ДОЙДЕТЕ'),
          h('faq-title', 'Въпроси и отговори'),
          faq(
            'faq-items',
            [
              'Входът свободен ли е? | Да, но местата са ограничени. Пишете ни, за да запазим място и за вас.',
              'Достъпно ли е мястото? | Залата е на нивото на улицата и има достъпна тоалетна. Пишете ни, ако имате нужда от друго.',
              'Мога ли да дойда с деца? | Разбира се. Ще има кът за най-малките.',
            ].join('\n'),
          ),
        ]),
        column('faq-picture', 4, [art('faq-art', 'microphone', 'scroll', 'narrow')]),
      ]),
    ]),
    contact({
      title: 'Ще се радваме да се срещнем.',
      text: 'Имате въпрос за програмата, участието или достъпността на мястото? Пишете на организаторите.',
      submit: 'Пишете на организаторите',
      picture: 'paper-plane',
      tone: 'soft',
    }),
  ],
);
