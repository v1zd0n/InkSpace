// Writes the five templates of the wizard (src/wizard/templates/*.json) from short descriptions:
// `pnpm --filter @ssb/studio templates`. Change the templates here, not in the JSON files.
//
// Every template is a world, built like the sites the snail makes:
// - a painted scene across the screen with the title on a plaque of that world (a marquee for
//   the fair, a sheet of paper for the shop, a hanging sign for the garden…);
// - the character and the objects of the world further down, as stickers;
// - numbered chapters, cards that are things of the world (tickets, notes, a chalkboard);
// - edges where the tone changes, and a theme of its own (colours and fonts).
// The pictures are in src/wizard/templates/art (made with `pnpm --filter @ssb/agent art`; the
// prompts are in docs/site-worlds.md). A template points to them with {{art:<id>}}, and a new
// site gets its own copy of each in its media.
//
// What the wizard relies on: the ids in `sections` (the parts people may leave out), the
// anchors the menu links to, the scene `hero` (a photo from the wizard takes the place of its
// painting), the section `contact` with its form, and {{name}}, {{about}} and {{year}} in the
// texts. Chapters ("01 · …") are counted again when parts are left out. A card fills its
// column, so it always stands alone in one.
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
/** A picture of the template, by its id in src/wizard/templates/art. */
const art = (id) => `{{art:${id}}}`;

/** A heading; `eyebrow` is the small line over it, `accent` one of its words written by hand. */
const h = (id, text, level = 2, { eyebrow, accent } = {}) =>
  b(id, 'heading', { text, level, ...(eyebrow ? { eyebrow } : {}), ...(accent ? { accent } : {}) });
const p = (id, text, base = {}) => b(id, 'text', { text }, [], style(base));
const lead = (id, text) => p(id, text, { fontSize: 'lg' });
const tag = (id, text) => p(id, text, { fontSize: 'sm', fontWeight: 'bold' });
const button = (id, label, href, variant = 'primary') =>
  b(id, 'button', { label, href, variant, newTab: false });
const line = (id, look = 'short') => b(id, 'divider', { look });
/** A card that is a thing of the world: a ticket, a note, a polaroid, a chalkboard, a stamp. */
const card = (id, children, look) =>
  b(id, 'card', { variant: 'raised', ...(look ? { look } : {}) }, children);
const feature = (id, icon, title, text, level = 3, layout = 'stacked') =>
  b(id, 'feature', { icon, title, text, level, layout });
const stats = (id, items) => b(id, 'stats', { items });
/** Room between a part's words and the cards or numbers under them. */
const gap = (id, size = 'sm') => b(id, 'spacer', { size });
const faq = (id, items) => b(id, 'faq', { items: items.join('\n') });
const quote = (id, text, author, role) =>
  b(id, 'quote', { text, author, ...(role ? { role } : {}) });
/** A cut-out character or object of the world; decoration, it pops in when scrolled to. */
const sticker = (id, picture, { pose = 'stand', size = 'm', align = 'center' } = {}) =>
  b(id, 'sticker', {
    src: art(picture),
    alt: '',
    decorative: true,
    pose,
    size,
    align,
    motion: 'pop',
  });
/** A band of words between the parts; they slide only while the page is scrolled. */
const band = (items, tone = 'brand', tilt = true) =>
  b('band', 'marquee', { text: items.join('\n'), tone, tilt });

const column = (id, span, children) =>
  b(id, 'column', {}, children, { base: { span }, tablet: { span: span === 4 ? 6 : 12 } });
const row = (id, children) =>
  b(id, 'columns', {}, children, {
    base: { gap: 'token:space-6' },
    tablet: { gap: 'token:space-4' },
    mobile: { gap: 'token:space-4' },
  });
/**
 * A part of the page. Every part rises softly into view while scrolling; its bottom edge (a
 * wave, torn paper, hills…) is given where the next part has another tone, so it is seen.
 */
const section = (id, label, anchor, children, { tone = 'plain', edge, texture, atmosphere } = {}) =>
  b(
    id,
    'section',
    {
      label,
      ...(anchor ? { anchor } : {}),
      tone,
      motion: 'rise',
      ...(edge ? { edge } : {}),
      ...(texture ? { texture } : {}),
      ...(atmosphere ? { atmosphere } : {}),
    },
    children,
    {
      base: { paddingBlock: 'token:space-9', paddingInline: 'token:space-7' },
      mobile: { paddingBlock: 'token:space-7', paddingInline: 'token:space-4' },
    },
  );

/** The opening: the painting of the world, the name on its plaque, two ways on. */
const scene = ({
  backdrop,
  character,
  composition,
  plaque,
  atmosphere = 'none',
  focus = 'center',
  eyebrow,
  primary,
  secondary,
}) =>
  b(
    'hero',
    'scene',
    {
      label: 'Начало',
      backdrop: art(backdrop),
      ...(character ? { character: art(character) } : {}),
      composition,
      plaque,
      atmosphere,
      focus,
      height: 'screen',
      depth: 'parallax',
    },
    [
      h('hero-title', '{{name}}', 1, { eyebrow }),
      p('hero-text', '{{about}}'),
      button('hero-button', ...primary),
      button('hero-more', ...secondary, 'secondary'),
    ],
  );

/** The contact form in a box of the page's colour, beside a few words (and an object). */
const contact = ({ eyebrow, title, accent, text, submit, picture, tone = 'plain' }) => {
  const fields = column('contact-fields', 7, [
    b('contact-form', 'contact-form', { submitLabel: submit }),
  ]);
  fields.style = {
    base: { span: 7, padding: 'token:space-6', backgroundColor: 'token:background' },
    tablet: { span: 12 },
    mobile: { padding: 'token:space-4' },
  };
  return section(
    'contact',
    'Контакти',
    'kontakti',
    [
      row('contact-layout', [
        column('contact-intro', 5, [
          h('contact-title', title, 2, { eyebrow, accent }),
          p('contact-text', text),
          ...(picture
            ? [sticker('contact-sticker', picture, { pose: 'tilt', align: 'left' })]
            : []),
        ]),
        fields,
      ]),
    ],
    { tone },
  );
};

const menu = (links) =>
  b('menu', 'navigation', {
    brand: '{{name}}',
    links: ['Начало | #main', ...links, 'Контакти | #kontakti'].join('\n'),
  });
const footer = () => b('footer', 'footer', { text: '© {{year}} {{name}}' });

function eachBlock(blocks, visit) {
  for (const block of blocks) {
    visit(block);
    eachBlock(block.children, visit);
  }
}

/**
 * Writes one template. `theme` is its own colours (every text colour readable on the background,
 * a test checks), fonts, spacing and corners; `palette` the ready-made theme closest to it;
 * `accent` how the handwritten words of its headings look. The two fonts of a theme agree on
 * the Bulgarian forms of the letters (д like g, т like m): both have them or neither does.
 */
function save(id, { palette, theme, accent }, sections, links, parts) {
  const blocks = [menu(links), ...parts, footer()];
  eachBlock(blocks, (block) => {
    if (block.type !== 'heading' || !block.props.accent) return;
    if (!block.props.text.includes(block.props.accent))
      throw new Error(`${id}: "${block.props.accent}" is not in "${block.props.text}"`);
    block.props.accentStyle = accent;
  });
  const template = { id, palette, theme, sections, blocks };
  writeFileSync(new URL(`${id}.json`, folder), `${JSON.stringify(template, null, 2)}\n`);
}

const soft = { sm: 4, md: 10, lg: 18 };

// Блог – „Нощната читалня“: кът за четене нощем, гваш; тъмна тема с кехлибарена лампа.
save(
  'blog',
  {
    palette: 'night',
    accent: 'elegant',
    theme: {
      colors: {
        primary: '#ffc46b',
        secondary: '#9fd3c7',
        background: '#161d29',
        text: '#f4ede1',
        accent: '#f2a48c',
      },
      fonts: { heading: 'cormorant-garamond', body: 'lora' },
      spacing: { unit: 0.3 },
      radii: soft,
    },
  },
  ['posts', 'about'],
  ['Статии | #statii', 'За мен | #za-men'],
  [
    scene({
      backdrop: 'blog-scene',
      composition: 'left',
      plaque: 'glass',
      eyebrow: 'Записки, писани вечер',
      primary: ['Към статиите', '#statii'],
      secondary: ['Кой пише тук', '#za-men'],
    }),
    section(
      'posts',
      'Статии',
      'statii',
      [
        h('posts-title', 'Последно от бележника', 2, {
          eyebrow: '01 · Статии',
          accent: 'бележника',
        }),
        p(
          'posts-intro',
          'Малко любопитство, нова гледна точка и по нещо, за което да мислите после.',
        ),
        gap('posts-space'),
        row('posts-row', [
          column('posts-row-1', 4, [
            card(
              'post-1',
              [
                tag('post-1-category', 'НАБЛЮДЕНИЯ'),
                h('post-1-title', 'Красотата на обикновените дни', 3),
                p(
                  'post-1-text',
                  'Разходка без посока, разговор на прага и светлината в края на деня. Най-хубавите истории често са точно до нас.',
                ),
              ],
              'polaroid',
            ),
          ]),
          column('posts-row-2', 4, [
            card(
              'post-2',
              [
                tag('post-2-category', 'ИДЕИ'),
                h('post-2-title', 'Да оставим място за новото', 3),
                p(
                  'post-2-text',
                  'За малките промени, които ни карат да видим познатото различно, и за смелостта да опитаме нещо за първи път.',
                ),
              ],
              'polaroid',
            ),
          ]),
          column('posts-row-3', 4, [
            card(
              'post-3',
              [
                tag('post-3-category', 'ХОРА И МЕСТА'),
                h('post-3-title', 'По пътя се срещат истории', 3),
                p(
                  'post-3-text',
                  'Има места, които помним заради хората им. И хора, които ни показват света от съвсем друга страна.',
                ),
              ],
              'polaroid',
            ),
          ]),
        ]),
      ],
      { edge: 'torn' },
    ),
    // A light page torn out of the notebook, in the middle of the dark ones.
    section(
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
      { tone: 'dark', edge: 'torn' },
    ),
    section(
      'about',
      'За мен',
      'za-men',
      [
        row('about-layout', [
          column('about-picture', 5, [sticker('about-cat', 'blog-cat', { size: 'l' })]),
          column('about-story', 7, [
            h('about-title', 'Здравейте. Радвам се, че сте тук.', 2, {
              eyebrow: '02 · За мен',
              accent: 'тук',
            }),
            lead(
              'about-text',
              'Обичам бавните сутрини, дългите разходки и разговорите, след които светът изглежда малко по-различен.\n\nТова е моето място за истории, въпроси и малки открития. Ако някоя тема ви е близка, ще се радвам да я продължим заедно.',
            ),
          ]),
        ]),
      ],
      { tone: 'soft', texture: 'grain', edge: 'torn' },
    ),
    contact({
      eyebrow: '03 · Пишете ми',
      title: 'Всяка добра история започва с разговор.',
      accent: 'разговор',
      text: 'Въпрос, идея за тема или просто едно „здравей“? Пишете ми.',
      submit: 'Изпрати писмото',
      picture: 'blog-notebook',
    }),
  ],
);

// Портфолио – „Ателието на покрива“: ателие с прозорец към покривите по здрач, плосък стил със
// зърно; лилаво, корал и тюркоаз.
save(
  'portfolio',
  {
    palette: 'elegant',
    accent: 'highlight',
    theme: {
      colors: {
        primary: '#5b2a86',
        secondary: '#0f6b66',
        background: '#fbf7f4',
        text: '#231a30',
        accent: '#b03a2e',
      },
      fonts: { heading: 'unbounded', body: 'manrope' },
      spacing: { unit: 0.3 },
      radii: soft,
    },
  },
  ['works', 'skills', 'reviews'],
  ['Проекти | #proekti', 'Умения | #umenia', 'Отзиви | #otzivi'],
  [
    scene({
      backdrop: 'portfolio-scene',
      composition: 'right',
      plaque: 'paper',
      focus: 'left',
      eyebrow: 'Портфолио · {{year}}',
      primary: ['Вижте проектите', '#proekti'],
      secondary: ['Да работим заедно', '#kontakti'],
    }),
    band(['Визуална идентичност', 'Илюстрация', 'Уеб дизайн', 'Фотография', 'Опаковки']),
    section(
      'works',
      'Проекти',
      'proekti',
      [
        row('works-head', [
          column('works-words', 8, [
            h('works-title', 'Избрани проекти', 2, { eyebrow: '01 · Проекти', accent: 'проекти' }),
            p(
              'works-intro',
              'Различни задачи и един и същ въпрос в началото: какво трябва да усети човекът отсреща?',
            ),
          ]),
          column('works-picture', 4, [
            sticker('works-palette', 'portfolio-palette', { pose: 'tilt', align: 'right' }),
          ]),
        ]),
        gap('works-space'),
        row('works-row', [
          column('works-row-1', 4, [
            card(
              'work-1',
              [
                tag('work-1-category', '01 / ВИЗУАЛНА ИДЕНТИЧНОСТ'),
                feature(
                  'work-1-feature',
                  'palette',
                  'Студио „Форма“',
                  'Отличим визуален език, който свързва марката, историята ѝ и хората зад нея.',
                ),
                line('work-1-rule', 'dots'),
                p('work-1-detail', 'Концепция · Цветове · Типография', { fontSize: 'sm' }),
              ],
              'polaroid',
            ),
          ]),
          column('works-row-2', 4, [
            card(
              'work-2',
              [
                tag('work-2-category', '02 / ДИГИТАЛЕН ДИЗАЙН'),
                feature(
                  'work-2-feature',
                  'globe',
                  'Журнал „Бавно“',
                  'Спокойно място за дълги текстове, подредено за удобно четене.',
                ),
                line('work-2-rule', 'dots'),
                p('work-2-detail', 'Структура · Интерфейс · Реализация', { fontSize: 'sm' }),
              ],
              'polaroid',
            ),
          ]),
          column('works-row-3', 4, [
            card(
              'work-3',
              [
                tag('work-3-category', '03 / ФОТОГРАФИЯ'),
                feature(
                  'work-3-feature',
                  'camera',
                  'Градски истории',
                  'Поредица снимки, която открива любопитното в познатите улици.',
                ),
                line('work-3-rule', 'dots'),
                p('work-3-detail', 'Проучване · Снимки · Послание', { fontSize: 'sm' }),
              ],
              'polaroid',
            ),
          ]),
        ]),
      ],
      { edge: 'zigzag' },
    ),
    section(
      'skills',
      'Умения',
      'umenia',
      [
        h('skills-title', 'Мисъл преди форма.', 2, { eyebrow: '02 · Как работя', accent: 'форма' }),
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
          column('skills-numbers-column', 8, [
            stats(
              'skills-numbers',
              '8 | години опит\n40+ | завършени проекта\n12 | екипа, с които работя',
            ),
          ]),
          column('skills-picture', 4, [sticker('skills-easel', 'portfolio-easel')]),
        ]),
      ],
      { tone: 'soft', texture: 'grid', edge: 'zigzag' },
    ),
    section(
      'reviews',
      'Отзиви',
      'otzivi',
      [
        h('reviews-title', 'Какво казват след работата', 2, { eyebrow: '03 · Отзиви' }),
        quote(
          'reviews-quote',
          'Работата вървеше леко, а резултатът се оказа по-добър, отколкото си го представяхме.',
          'Мария Петрова',
          'Студио „Форма“',
        ),
      ],
      { tone: 'dark', edge: 'zigzag' },
    ),
    contact({
      eyebrow: '04 · Контакти',
      title: 'Следващият проект може да е вашият.',
      accent: 'вашият',
      text: 'Разкажете ми какво искате да създадете, за кого е и какво трябва да промени.',
      submit: 'Обсъдете проект',
      tone: 'soft',
    }),
  ],
);

// Малък бизнес – „Улицата сутрин“: калдъръмена улица с магазинче, гваш; теракота и градински
// зелено.
save(
  'business',
  {
    palette: 'classic',
    accent: 'script',
    theme: {
      colors: {
        primary: '#a3402a',
        secondary: '#3f6b4f',
        background: '#fbf6ee',
        text: '#2a211c',
        accent: '#8a5a12',
      },
      fonts: { heading: 'playfair-display', body: 'jost' },
      spacing: { unit: 0.25 },
      radii: soft,
    },
  },
  ['services', 'about', 'hours', 'faq'],
  ['Услуги | #uslugi', 'За нас | #za-nas', 'Работно време | #rabotno-vreme', 'Въпроси | #vaprosi'],
  [
    scene({
      backdrop: 'business-scene',
      character: 'business-cat',
      composition: 'left',
      plaque: 'paper',
      focus: 'right',
      eyebrow: 'Отворено всеки делник от 9:00',
      primary: ['Вижте услугите', '#uslugi'],
      secondary: ['Направете запитване', '#kontakti'],
    }),
    section('services', 'Услуги', 'uslugi', [
      h('services-title', 'С какво помагаме', 2, { eyebrow: '01 · Услуги', accent: 'помагаме' }),
      p('services-intro', 'Три неща, които правим всеки ден. За всичко останало просто попитайте.'),
      gap('services-space'),
      row('services-row', [
        column('services-1', 4, [
          card(
            'service-1',
            [
              feature(
                'service-1-feature',
                'message',
                'Разговор и оферта',
                'Казвате какво ви трябва, ние – колко ще струва и кога ще е готово. Без изненади после.',
              ),
            ],
            'note',
          ),
        ]),
        column('services-2', 4, [
          card(
            'service-2',
            [
              feature(
                'service-2-feature',
                'hammer',
                'Работа по поръчка',
                'По вашите мерки, вкус и срок. Всяка поръчка минава през ръцете на човек, когото познавате.',
              ),
            ],
            'note',
          ),
        ]),
        column('services-3', 4, [
          card(
            'service-3',
            [
              feature(
                'service-3-feature',
                'shield',
                'Грижа и след това',
                'Ако след месец имате въпрос или нещо трябва да се оправи, пак сме насреща.',
              ),
            ],
            'note',
          ),
        ]),
      ]),
    ]),
    band(
      [
        'Ясна цена предварително',
        'Отговор до един работен ден',
        'Гаранция за всяка поръчка',
        'Уговорка и в събота',
      ],
      'dark',
      false,
    ),
    section(
      'about',
      'За нас',
      'za-nas',
      [
        row('about-layout', [
          column('about-intro', 7, [
            h('about-title', 'Правим нещата с внимание.', 2, {
              eyebrow: '02 · За нас',
              accent: 'внимание',
            }),
            lead(
              'about-text',
              'Започнахме малко, с няколко верни клиенти. Растем бавно, защото всеки, който ни се довери, заслужава да го познаваме по име.',
            ),
            gap('about-space'),
            stats(
              'about-numbers',
              '12 | години на същото място\n800+ | доволни клиенти\n24 ч | за отговор',
            ),
          ]),
          column('about-picture', 5, [
            sticker('about-basket', 'business-basket', { pose: 'tilt', size: 'l' }),
          ]),
        ]),
        gap('about-values-space', 'md'),
        row('about-values', [
          column('about-value-1-column', 6, [
            feature(
              'about-value-1',
              'check',
              'Ясни уговорки',
              'Знаете какво включва работата, колко струва и кога е готова.',
              3,
              'beside',
            ),
          ]),
          column('about-value-2-column', 6, [
            feature(
              'about-value-2',
              'users',
              'Без посредници',
              'Говорите направо с хората, които вършат работата.',
              3,
              'beside',
            ),
          ]),
        ]),
      ],
      { tone: 'brand', edge: 'wave' },
    ),
    section(
      'hours',
      'Работно време',
      'rabotno-vreme',
      [
        row('hours-layout', [
          column('hours-heading', 6, [
            h('hours-title', 'Кога да ни намерите', 2, {
              eyebrow: '03 · Работно време',
              accent: 'намерите',
            }),
            p('hours-note', 'За среща извън работното време ни пишете предварително.'),
            button('hours-button', 'Уговорете среща', '#kontakti', 'secondary'),
          ]),
          column('hours-details', 6, [
            // The cat of the opening peeks over the chalkboard with the hours.
            sticker('hours-cat', 'business-cat', { pose: 'peek', size: 's', align: 'right' }),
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
              'board',
            ),
          ]),
        ]),
      ],
      { tone: 'soft', texture: 'paper', edge: 'wave' },
    ),
    section(
      'faq',
      'Въпроси',
      'vaprosi',
      [
        h('faq-title', 'Често ни питат', 2, { eyebrow: '04 · Въпроси' }),
        faq('faq-items', [
          'Колко струва една услуга? | Зависи от обема на работата. След кратък разговор получавате ясна цена, без скрити разходи.',
          'Колко бързо отговаряте? | В рамките на един работен ден, често и по-рано.',
          'Работите ли и с фирми? | Да, с хора и с фирми, малки и големи.',
        ]),
      ],
      { edge: 'wave' },
    ),
    contact({
      eyebrow: '05 · Контакти',
      title: 'Кажете ни от какво имате нужда.',
      accent: 'нужда',
      text: 'Опишете задачата с няколко думи и оставете удобен начин да ви потърсим.',
      submit: 'Изпрати запитването',
      tone: 'soft',
    }),
  ],
);

// Организация – „Общата градина“: градина на хълмовете по залез, пейзаж на слоеве; листа и глина.
save(
  'organisation',
  {
    palette: 'nature',
    accent: 'script',
    theme: {
      colors: {
        primary: '#2f6b3a',
        secondary: '#7a4e1d',
        background: '#f8f6ef',
        text: '#1f2a1f',
        accent: '#9c3d1a',
      },
      fonts: { heading: 'alegreya', body: 'rubik' },
      spacing: { unit: 0.3 },
      radii: { sm: 8, md: 16, lg: 26 },
    },
  },
  ['mission', 'activities', 'join'],
  ['Мисия | #misia', 'Дейности | #deynosti', 'Включете се | #vklyuchete-se'],
  [
    scene({
      backdrop: 'organisation-scene',
      character: 'organisation-hedgehog',
      composition: 'center',
      plaque: 'sign',
      eyebrow: 'Съседи, доброволци, приятели',
      primary: ['Нашата мисия', '#misia'],
      secondary: ['Включете се', '#vklyuchete-se'],
    }),
    section(
      'mission',
      'Мисия',
      'misia',
      [
        row('mission-layout', [
          column('mission-story', 7, [
            h('mission-title', 'Промяната започва на две крачки от дома.', 2, {
              eyebrow: '01 · Мисия',
              accent: 'дома',
            }),
            lead(
              'mission-text',
              'Вярваме, че една улица се променя, когато хората на нея се познават. Работим открито, учим се един от друг и започваме от малките неща.\n\nВсичко започна с няколко души и една обща идея. Днес сме много повече, но правим нещата по същия начин: заедно и с грижа.',
            ),
            gap('mission-space'),
            stats('mission-numbers', '120+ | доброволци\n35 | инициативи\n8 | години заедно'),
          ]),
          column('mission-picture', 5, [
            sticker('mission-basket', 'organisation-basket', { pose: 'tilt', size: 'l' }),
          ]),
        ]),
      ],
      { edge: 'hills' },
    ),
    section(
      'activities',
      'Дейности',
      'deynosti',
      [
        h('activities-title', 'Така даваме живот на мисията', 2, {
          eyebrow: '02 · Дейности',
          accent: 'живот',
        }),
        gap('activities-space'),
        row('activities-row', [
          column('activity-1-column', 4, [
            card(
              'activity-1',
              [
                feature(
                  'activity-1-feature',
                  'heart',
                  'Съседска помощ',
                  'Пазаруване, компания или поправка на ограда – за хората, които имат нужда от ръка.',
                ),
              ],
              'stamp',
            ),
          ]),
          column('activity-2-column', 4, [
            card(
              'activity-2',
              [
                feature(
                  'activity-2-feature',
                  'graduation',
                  'Знания',
                  'Срещи и работилници, на които идеите стават умения.',
                ),
              ],
              'stamp',
            ),
          ]),
          column('activity-3-column', 4, [
            card(
              'activity-3',
              [
                feature(
                  'activity-3-feature',
                  'leaf',
                  'Зелени дела',
                  'Садим, почистваме и се грижим за общите места.',
                ),
              ],
              'stamp',
            ),
          ]),
        ]),
      ],
      { tone: 'soft', texture: 'grain', edge: 'hills' },
    ),
    section(
      'join',
      'Включете се',
      'vklyuchete-se',
      [
        row('join-layout', [
          column('join-words', 7, [
            h('join-title', 'Има място за всеки, който иска да помогне.', 2, {
              eyebrow: '03 · Включете се',
              accent: 'всеки',
            }),
            p(
              'join-intro',
              'Всяко умение, идея и свободен час могат да са началото на нещо добро.',
            ),
            gap('join-space'),
            feature(
              'join-volunteer',
              'users',
              'Станете доброволец',
              'Кажете ни с какво искате да помогнете и кога имате време.',
              3,
              'beside',
            ),
            gap('join-between'),
            feature(
              'join-partner',
              'handshake',
              'Станете партньор',
              'Обединете сили с нас със знания, ресурси или обща инициатива.',
              3,
              'beside',
            ),
            button('join-button', 'Искам да помогна', '#kontakti'),
          ]),
          column('join-picture', 5, [
            // The hedgehog of the opening peeks over a volunteer's words.
            sticker('join-hedgehog', 'organisation-hedgehog', { pose: 'peek' }),
            card(
              'join-quote-card',
              [
                quote(
                  'join-quote',
                  'Дойдох да помогна за един ден. Останах, защото тук намерих хора, с които искам да правя добро.',
                  'Елена',
                  'доброволка',
                ),
              ],
              'note',
            ),
          ]),
        ]),
      ],
      { tone: 'brand', atmosphere: 'fireflies', edge: 'hills' },
    ),
    contact({
      eyebrow: '04 · Контакти',
      title: 'Нека направим следващата крачка заедно.',
      accent: 'заедно',
      text: 'Пишете ни за доброволчество, партньорство или въпрос за нашата работа.',
      submit: 'Свържете се с екипа',
      tone: 'soft',
    }),
  ],
);

// Събитие – „Нощен панаир“: площад с шатра и гирлянди нощем, анимационен стил; корал, нощно синьо
// и злато.
save(
  'event',
  {
    palette: 'bold',
    accent: 'script',
    theme: {
      colors: {
        primary: '#c2352b',
        secondary: '#1f5f7a',
        background: '#fff8ef',
        text: '#1f1626',
        accent: '#a5480a',
      },
      fonts: { heading: 'dela-gothic-one', body: 'onest' },
      spacing: { unit: 0.25 },
      radii: soft,
    },
  },
  ['programme', 'place', 'faq'],
  ['Програма | #programa', 'Място | #myasto', 'Въпроси | #vaprosi'],
  [
    scene({
      backdrop: 'event-scene',
      character: 'event-owl',
      composition: 'center',
      plaque: 'marquee',
      atmosphere: 'sparkles',
      eyebrow: 'Запазете си вечерта',
      primary: ['Вижте програмата', '#programa'],
      secondary: ['Попитайте ни', '#kontakti'],
    }),
    band(['Разговори', 'Работилници', 'Музика до късно', 'Нови познанства', 'Вход с регистрация']),
    section(
      'programme',
      'Програма',
      'programa',
      [
        row('programme-head', [
          column('programme-words', 8, [
            h('programme-title', 'Програмата на деня', 2, {
              eyebrow: '01 · Програма',
              accent: 'деня',
            }),
            p(
              'programme-intro',
              'От първото кафе до последната песен вечерта. Денят е подреден така, че да не изпуснете нищо.',
            ),
          ]),
          column('programme-picture', 4, [
            sticker('programme-tickets', 'event-tickets', { pose: 'tilt', align: 'right' }),
          ]),
        ]),
        gap('programme-space'),
        row('programme-row', [
          column('programme-1-column', 4, [
            card(
              'programme-1',
              [
                tag('programme-1-time', '10:00 · СУТРИН'),
                feature(
                  'programme-1-feature',
                  'coffee',
                  'Събираме се',
                  'Кафе, запознанства и кратко откриване, преди денят да е набрал скорост.',
                ),
              ],
              'ticket',
            ),
          ]),
          column('programme-2-column', 4, [
            card(
              'programme-2',
              [
                tag('programme-2-time', '13:30 · СЛЕДОБЕД'),
                feature(
                  'programme-2-feature',
                  'lightbulb',
                  'Разговори и работилници',
                  'Хора с опит разказват какво знаят, а после пробвате сами.',
                ),
              ],
              'ticket',
            ),
          ]),
          column('programme-3-column', 4, [
            card(
              'programme-3',
              [
                tag('programme-3-time', '18:00 · ВЕЧЕР'),
                feature(
                  'programme-3-feature',
                  'music',
                  'Музика под гирляндите',
                  'Свирим, хапваме и продължаваме разговорите до късно.',
                ),
              ],
              'ticket',
            ),
          ]),
        ]),
      ],
      { edge: 'torn' },
    ),
    section(
      'place',
      'Място',
      'myasto',
      [
        row('place-layout', [
          column('place-intro', 6, [
            h('place-title', 'Къде ще се видим', 2, { eyebrow: '02 · Място', accent: 'видим' }),
            p(
              'place-intro-text',
              'Точния адрес, датата и часа на началото обявяваме тук. Пишете ни и ще ги научите първи.',
            ),
            button('place-contact', 'Пишете ни', '#kontakti'),
          ]),
          column('place-details', 6, [
            card(
              'place-card',
              [
                feature(
                  'place-address',
                  'map-pin',
                  'Място и достъп',
                  'Адресът, транспортът и достъпът за всички ще бъдат описани тук.',
                  3,
                  'beside',
                ),
                feature(
                  'place-time',
                  'calendar',
                  'Дата и час',
                  'Потвърждаваме ги поне месец преди събитието.',
                  3,
                  'beside',
                ),
              ],
              'note',
            ),
          ]),
        ]),
      ],
      { tone: 'dark', atmosphere: 'stars', edge: 'torn' },
    ),
    section(
      'faq',
      'Въпроси',
      'vaprosi',
      [
        row('faq-layout', [
          column('faq-words', 8, [
            h('faq-title', 'Преди да дойдете', 2, { eyebrow: '03 · Въпроси' }),
            faq('faq-items', [
              'Входът свободен ли е? | Да, но местата са ограничени. Пишете ни и ще запазим място и за вас.',
              'Достъпно ли е мястото? | Да, входът е на нивото на улицата и има достъпна тоалетна. Ако имате нужда от друго, кажете ни предварително.',
              'Мога ли да дойда с деца? | Разбира се. Ще има кът за най-малките.',
            ]),
          ]),
          // The owl of the opening, now beside the questions.
          column('faq-picture', 4, [sticker('faq-owl', 'event-owl', { size: 'l' })]),
        ]),
      ],
      { tone: 'soft', texture: 'paper', edge: 'torn' },
    ),
    contact({
      eyebrow: '04 · Контакти',
      title: 'Ще ви запазим място.',
      accent: 'място',
      text: 'Въпрос за програмата, участието или достъпа? Пишете на организаторите и ще отговорим до един ден.',
      submit: 'Пишете на организаторите',
    }),
  ],
);
