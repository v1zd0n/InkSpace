import { fontById, registry } from '@ssb/blocks';
import type { LicenceKey, SyncChanges } from '@ssb/deploy';
import type { Block, Page, Site } from '@ssb/schema';

/** What the README needs to know besides the site itself. */
export interface ReadmeFacts {
  /** `owner/name`. */
  repository: string;
  branch: string;
  /** Where the site is online from InkSpace, if it is. */
  url: string | null;
  pagesUrl: string | null;
  licence: LicenceKey;
  /** The paths of the built site. */
  files: readonly string[];
}

type Language = 'bg' | 'en';

const languageOf = (site: Site): Language =>
  site.settings.language.startsWith('bg') ? 'bg' : 'en';

/** People's text inside Markdown: one line, with nothing that would become formatting or HTML. */
export function markdownText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_{}[\]()#+!|<>~@$]/g, '\\$&');
}

function eachBlock(blocks: readonly Block[], visit: (block: Block) => void): void {
  for (const block of blocks) {
    visit(block);
    eachBlock(block.children, visit);
  }
}

/** The headings of a page in order, without the main one, at most `limit`. */
function headingsOf(page: Page, limit = 5): string[] {
  const found: string[] = [];
  eachBlock(page.root.children, (block) => {
    const { text, level } = block.props as { text?: unknown; level?: unknown };
    if (block.type === 'heading' && typeof text === 'string' && text.trim() && level !== 1) {
      found.push(text);
    }
  });
  return found.slice(0, limit);
}

/** How many blocks of each kind the site has, by the kind's name, most used first. */
function blockCounts(site: Site, language: Language): [string, number][] {
  const counts = new Map<string, number>();
  for (const page of site.pages) {
    eachBlock(page.root.children, ({ type }) => counts.set(type, (counts.get(type) ?? 0) + 1));
  }
  return [...counts]
    .map(([type, count]): [string, number] => [
      registry.get(type)?.labels[language].name ?? type,
      count,
    ])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const licences: Record<LicenceKey, { name: string; bg: string; en: string }> = {
  mit: {
    name: 'MIT',
    bg: 'Всеки може да ползва, променя и разпространява съдържанието на хранилището, включително с търговска цел, стига да запази името на автора и текста на лиценза.',
    en: 'Anyone may use, change and share what is in this repository, also commercially, as long as the author’s name and the licence text are kept.',
  },
  'apache-2.0': {
    name: 'Apache 2.0',
    bg: 'Всеки може да ползва, променя и разпространява съдържанието, включително с търговска цел, стига да запази лиценза и да отбележи какво е променил. Лицензът дава и права върху патенти.',
    en: 'Anyone may use, change and share the contents, also commercially, as long as the licence is kept and changes are noted. It grants patent rights as well.',
  },
  'gpl-3.0': {
    name: 'GPL 3.0',
    bg: 'Всеки може да ползва и променя съдържанието, но ако разпространява своя версия, тя трябва да е отворена под същия лиценз.',
    en: 'Anyone may use and change the contents, but a version that is shared must be open under the same licence.',
  },
  'cc0-1.0': {
    name: 'CC0 1.0',
    bg: 'Авторът се отказва от правата си: всеки може да прави каквото иска със съдържанието, без да пита.',
    en: 'The author gives up all rights: anyone may do anything with the contents without asking.',
  },
};

const texts = {
  bg: {
    online: 'Сайтът онлайн',
    pages: 'GitHub Pages',
    contents: 'Съдържание',
    about: 'За сайта',
    aboutText: (name: string, pages: number, language: string) =>
      `**${name}** е сайт с ${pages} ${pages === 1 ? 'страница' : 'страници'} на език \`${language}\`. Направен е с [InkSpace](https://inkspace.app) и тук са готовите му файлове – точно каквито ги виждат посетителите.`,
    pagesTitle: 'Страници',
    pagesHead: '| Страница | Адрес | Какво има в нея |\n| --- | --- | --- |',
    noindex: 'не се показва в търсачките',
    blocks: 'От какво е направен',
    blocksText: 'Всяка страница е подредена от блокове. В целия сайт има:',
    design: 'Дизайн',
    designText:
      'Цветовете и шрифтовете са променливи в CSS (`--color-primary`, `--font-heading` и т.н.), така че една промяна стига до целия сайт.',
    colourHead: '| Цвят | Стойност | За какво е |\n| --- | --- | --- |',
    colours: {
      primary: 'Бутони и важни неща',
      secondary: 'Допълва основния',
      background: 'Фон на страниците',
      text: 'Текст',
      accent: 'Малки открояващи се детайли',
    },
    colourNames: {
      primary: 'Основен',
      secondary: 'Втори',
      background: 'Фон',
      text: 'Текст',
      accent: 'Акцент',
    },
    fonts: (heading: string, body: string) =>
      `- **Заглавия:** ${heading}\n- **Текст:** ${body}\n- Шрифтовете са в самия сайт (папка \`fonts/\`) и не се теглят от чужди сървъри.`,
    access: 'Достъпност',
    accessList: [
      'Смислен HTML: заглавия по ред, `header`, `nav`, `main` и `footer`, за да се ориентират екранните четци.',
      'Всичко се ползва само с клавиатура, а фокусът се вижда.',
      'Картините имат описание, освен когато са само украса.',
      'Анимациите спират, ако посетителят е избрал „по-малко движение“.',
      'Изгледът се нагажда към телефон, таблет и компютър, и при увеличение до 400 %.',
    ],
    tech: 'Технологии',
    techList: [
      'Обикновени HTML и CSS с малко JavaScript там, където е нужен. Без рамки и без стъпка за компилиране.',
      'Всички адреси са относителни, затова сайтът работи във всяка папка на всеки хостинг.',
      'Картините са в `media/`, шрифтовете – в `fonts/`.',
      'За търсачките има описания, Open Graph, структурирани данни (JSON-LD) и `robots.txt`.',
    ],
    files: 'Файлове',
    fileNotes: {
      'index.html': 'началната страница',
      '404.html': 'страницата за грешен адрес',
      'fonts/': 'шрифтове',
      'media/': 'картини',
      'favicon.svg': 'иконата на сайта',
      'site.webmanifest': 'име и икона за телефон',
      'robots.txt': 'правила за търсачките',
      'sitemap.xml': 'карта на сайта за търсачките',
      'README.md': 'този файл',
      LICENSE: 'лицензът',
      '.nojekyll': 'казва на GitHub Pages да не променя файловете',
      '.inkspace/': 'списък на файловете, които пише InkSpace',
      page: (title: string) => `страницата „${title}“`,
    } as Record<string, unknown>,
    run: 'Как да го пуснете при себе си',
    runText: 'Не трябва нищо освен програма, която да показва файловете. Например:',
    runThen: 'После отворете `http://localhost:8000`.',
    publish: 'Как да го публикувате',
    publishList: (branch: string) => [
      `**GitHub Pages:** Settings → Pages → Deploy from a branch → \`${branch}\` и \`/ (root)\` → Save.`,
      '**Netlify, Vercel или Cloudflare Pages:** свържете хранилището; команда за компилиране няма, а папката е основната (`.`).',
      '**Собствен сървър:** качете файловете в папката на уеб сървъра и посочете `404.html` за грешни адреси.',
    ],
    sync: 'Как идват промените',
    syncText: (branch: string) =>
      `Сайтът се редактира в InkSpace. Когато има готова промяна, InkSpace сам я праща в клона \`${branch}\` като отделен commit, чието съобщение казва какво е променено. Когато нищо не е променено, commit няма.`,
    syncList: [
      'InkSpace пише само файловете, изброени в `.inkspace/files.json`. Ако промените някой от тях на ръка, следващата промяна от InkSpace ще го напише отново.',
      'Всичко друго е ваше и не се пипа: `LICENSE`, `CNAME`, `.github/` и всеки файл, който добавите.',
      'В този README InkSpace обновява само частта между двата невидими знака `inkspace:start` и `inkspace:end`. Пишете свободно над или под нея.',
      'InkSpace никога не изтрива чужди commit-и: винаги добавя върху последния.',
    ],
    help: 'Грешка или идея?',
    helpText: (issues: string) => `Пишете в [Issues](${issues}).`,
    licence: 'Лиценз',
    licenceText: (name: string) => `Лиценз **${name}** – пълният текст е в [LICENSE](LICENSE).`,
    licenceFonts:
      'Шрифтовете в `fonts/` са на своите автори и се разпространяват под SIL Open Font License 1.1. За картините важат правата на авторите им.',
    made: 'Направено с InkSpace – рисуваш или говориш и получаваш истински сайт.',
  },
  en: {
    online: 'The site online',
    pages: 'GitHub Pages',
    contents: 'Contents',
    about: 'About the site',
    aboutText: (name: string, pages: number, language: string) =>
      `**${name}** is a site of ${pages} ${pages === 1 ? 'page' : 'pages'} in the language \`${language}\`. It is made with [InkSpace](https://inkspace.app), and here are its finished files – exactly what visitors see.`,
    pagesTitle: 'Pages',
    pagesHead: '| Page | Address | What is on it |\n| --- | --- | --- |',
    noindex: 'hidden from search engines',
    blocks: 'What it is made of',
    blocksText: 'Every page is built from blocks. The whole site has:',
    design: 'Design',
    designText:
      'Colours and fonts are CSS variables (`--color-primary`, `--font-heading` and so on), so one change reaches the whole site.',
    colourHead: '| Colour | Value | What it is for |\n| --- | --- | --- |',
    colours: {
      primary: 'Buttons and important things',
      secondary: 'Goes with the primary colour',
      background: 'Background of the pages',
      text: 'Text',
      accent: 'Small details that stand out',
    },
    colourNames: {
      primary: 'Primary',
      secondary: 'Secondary',
      background: 'Background',
      text: 'Text',
      accent: 'Accent',
    },
    fonts: (heading: string, body: string) =>
      `- **Headings:** ${heading}\n- **Text:** ${body}\n- The fonts are part of the site (the \`fonts/\` folder) and are not loaded from other servers.`,
    access: 'Accessibility',
    accessList: [
      'Meaningful HTML: headings in order, `header`, `nav`, `main` and `footer` for screen readers.',
      'Everything works with the keyboard alone, and the focus is visible.',
      'Pictures have descriptions, unless they only decorate.',
      'Animations stop for visitors who prefer reduced motion.',
      'The layout fits phones, tablets and computers, and zoom up to 400 %.',
    ],
    tech: 'Technology',
    techList: [
      'Plain HTML and CSS with a little JavaScript where it is needed. No frameworks and no build step.',
      'All addresses are relative, so the site works in any folder of any host.',
      'Pictures are in `media/`, fonts in `fonts/`.',
      'For search engines there are descriptions, Open Graph, structured data (JSON-LD) and `robots.txt`.',
    ],
    files: 'Files',
    fileNotes: {
      'index.html': 'the home page',
      '404.html': 'the page for a wrong address',
      'fonts/': 'fonts',
      'media/': 'pictures',
      'favicon.svg': 'the icon of the site',
      'site.webmanifest': 'name and icon for phones',
      'robots.txt': 'rules for search engines',
      'sitemap.xml': 'map of the site for search engines',
      'README.md': 'this file',
      LICENSE: 'the licence',
      '.nojekyll': 'tells GitHub Pages to leave the files as they are',
      '.inkspace/': 'the list of the files InkSpace writes',
      page: (title: string) => `the page “${title}”`,
    } as Record<string, unknown>,
    run: 'Run it on your computer',
    runText: 'All you need is something that serves files. For example:',
    runThen: 'Then open `http://localhost:8000`.',
    publish: 'Publish it',
    publishList: (branch: string) => [
      `**GitHub Pages:** Settings → Pages → Deploy from a branch → \`${branch}\` and \`/ (root)\` → Save.`,
      '**Netlify, Vercel or Cloudflare Pages:** connect the repository; there is no build command, and the folder is the main one (`.`).',
      '**Your own server:** upload the files to the web server’s folder and use `404.html` for wrong addresses.',
    ],
    sync: 'How changes arrive',
    syncText: (branch: string) =>
      `The site is edited in InkSpace. When a change is ready, InkSpace sends it to the branch \`${branch}\` as a commit whose message says what changed. When nothing changed, there is no commit.`,
    syncList: [
      'InkSpace writes only the files listed in `.inkspace/files.json`. If you change one of them by hand, the next change from InkSpace writes it again.',
      'Everything else is yours and is left alone: `LICENSE`, `CNAME`, `.github/` and any file you add.',
      'In this README, InkSpace renews only the part between the two invisible marks `inkspace:start` and `inkspace:end`. Write freely above or below it.',
      'InkSpace never removes anyone’s commits: it always adds on top of the last one.',
    ],
    help: 'A mistake or an idea?',
    helpText: (issues: string) => `Write in [Issues](${issues}).`,
    licence: 'Licence',
    licenceText: (name: string) =>
      `The **${name}** licence – the full text is in [LICENSE](LICENSE).`,
    licenceFonts:
      'The fonts in `fonts/` belong to their authors and come under the SIL Open Font License 1.1. Pictures keep the rights of their authors.',
    made: 'Made with InkSpace – draw or speak and get a real site.',
  },
};

/** GitHub's address of a heading inside the file. */
const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');

/** The file tree of the README: folders once, each line with what it is. */
function fileTree(site: Site, facts: ReadmeFacts, language: Language): string {
  const notes = texts[language].fileNotes as Record<string, string> & {
    page: (title: string) => string;
  };
  const titles = new Map(site.pages.map((page) => [page.slug, page.title]));
  const lines = new Map<string, string>();
  for (const path of [
    ...facts.files,
    '.inkspace/files.json',
    '.nojekyll',
    'LICENSE',
    'README.md',
  ]) {
    const [first = path] = path.split('/');
    const name = first === path ? path : `${first}/`;
    const title = titles.get(first);
    lines.set(name, notes[name] ?? (name !== path && title ? notes.page(title) : ''));
  }
  const names = [...lines.keys()].sort(
    (a, b) => Number(b.endsWith('/')) - Number(a.endsWith('/')) || (a < b ? -1 : 1),
  );
  const width = Math.max(...names.map((name) => name.length)) + 2;
  return names
    .map((name) => {
      // Plain text in a code block: no fence and no comment mark may come from a page's title.
      const note = (lines.get(name) ?? '').replace(/[`<>\r\n]/g, ' ').trim();
      return note ? `${name.padEnd(width)}# ${note}` : name;
    })
    .join('\n');
}

/**
 * The README of a site's repository, in the site's language: what the site is, its pages, its
 * design, how it is built, run and published, how changes arrive and the licence. It has no
 * dates, so it changes only when the site does.
 */
export function siteReadme(site: Site, facts: ReadmeFacts): string {
  const language = languageOf(site);
  const t = texts[language];
  const name = markdownText(site.settings.name);
  const home = site.pages.find((page) => page.slug === '') ?? site.pages[0];
  const description = home?.seo.description?.trim();
  const colours = site.tokens.colors;
  const github = `https://github.com/${facts.repository}`;

  const links = [
    facts.url && `**${t.online}:** <${facts.url}>`,
    facts.pagesUrl && `**${t.pages}:** <${facts.pagesUrl}>`,
  ].filter(Boolean);

  const pageRows = site.pages.map((page) => {
    const about = [
      page.seo.description?.trim() && markdownText(page.seo.description),
      headingsOf(page).map(markdownText).join(' · '),
      page.seo.noindex && `_${t.noindex}_`,
    ].filter(Boolean);
    return `| ${markdownText(page.title)} | \`/${page.slug ? `${page.slug}/` : ''}\` | ${about.join('<br>') || '–'} |`;
  });

  const sections: [string, string][] = [
    [t.about, t.aboutText(name, site.pages.length, site.settings.language)],
    [t.pagesTitle, [t.pagesHead, ...pageRows].join('\n')],
    [
      t.blocks,
      [
        t.blocksText,
        '',
        ...blockCounts(site, language).map(
          ([label, count]) => `- ${markdownText(label)}: ${count}`,
        ),
      ].join('\n'),
    ],
    [
      t.design,
      [
        t.designText,
        '',
        t.colourHead,
        ...(Object.keys(t.colours) as (keyof typeof t.colours)[]).map(
          (key) => `| ${t.colourNames[key]} | \`${colours[key]}\` | ${t.colours[key]} |`,
        ),
        '',
        t.fonts(
          markdownText(fontById(site.tokens.fonts.heading).name),
          markdownText(fontById(site.tokens.fonts.body).name),
        ),
      ].join('\n'),
    ],
    [t.access, t.accessList.map((line) => `- ${line}`).join('\n')],
    [t.tech, t.techList.map((line) => `- ${line}`).join('\n')],
    [t.files, `\`\`\`text\n${fileTree(site, facts, language)}\n\`\`\``],
    [
      t.run,
      [
        t.runText,
        '',
        '```bash',
        `git clone ${github}.git`,
        `cd ${facts.repository.split('/')[1]}`,
        'python -m http.server 8000',
        '```',
        '',
        t.runThen,
      ].join('\n'),
    ],
    [
      t.publish,
      t
        .publishList(facts.branch)
        .map((line) => `- ${line}`)
        .join('\n'),
    ],
    [t.sync, [t.syncText(facts.branch), '', ...t.syncList.map((line) => `- ${line}`)].join('\n')],
    [t.help, t.helpText(`${github}/issues`)],
    [
      t.licence,
      [
        t.licenceText(licences[facts.licence].name),
        '',
        licences[facts.licence][language],
        '',
        t.licenceFonts,
      ].join('\n'),
    ],
  ];

  return [
    `# ${name}`,
    ...(description ? [`> ${markdownText(description)}`] : []),
    ...(links.length > 0 ? [links.join(' · ')] : []),
    `## ${t.contents}`,
    sections.map(([title]) => `- [${title}](#${anchor(title)})`).join('\n'),
    ...sections.flatMap(([title, body]) => [`## ${title}`, body]),
    '---',
    t.made,
  ].join('\n\n');
}

const messages = {
  bg: {
    update: 'Обнови',
    add: 'Добави',
    remove: 'Махни',
    pages: (count: number) => `${count} ${count === 1 ? 'страница' : 'страници'}`,
    and: ' и ',
    quote: (title: string) => `„${title}“`,
    pictures: (count: number) => (count === 1 ? 'картина' : `${count} картини`),
    files: 'файловете на сайта',
    readme: 'README',
    first: (name: string) => `Първа версия на „${name}“`,
  },
  en: {
    update: 'Update',
    add: 'Add',
    remove: 'Remove',
    pages: (count: number) => `${count} ${count === 1 ? 'page' : 'pages'}`,
    and: ' and ',
    quote: (title: string) => `“${title}”`,
    pictures: (count: number) => (count === 1 ? 'a picture' : `${count} pictures`),
    files: 'the files of the site',
    readme: 'the README',
    first: (name: string) => `First version of “${name}”`,
  },
};

/** The message of the first commit with the site. */
export function firstPushMessage(site: Site): string {
  return messages[languageOf(site)].first(site.settings.name.replace(/\s+/g, ' ').trim());
}

/** A commit's message for what changed: the pages by their titles, then pictures, then the rest. */
export function pushMessage(site: Site, changes: SyncChanges): string {
  const m = messages[languageOf(site)];
  const titles = new Map(
    site.pages.map((page) => [
      page.slug ? `${page.slug}/index.html` : 'index.html',
      page.title.replace(/\s+/g, ' ').trim(),
    ]),
  );
  const isPage = (path: string) => path.endsWith('index.html');
  const nameOf = (path: string) => m.quote(titles.get(path) ?? path.replace(/\/?index\.html$/, ''));
  const list = (paths: string[]) => {
    if (paths.length > 3) return m.pages(paths.length);
    const names = paths.map(nameOf);
    const last = names.pop() ?? '';
    return names.length > 0 ? `${names.join(', ')}${m.and}${last}` : last;
  };
  const parts: string[] = [];
  const say = (verb: string, paths: string[]) => {
    const pages = paths.filter(isPage);
    if (pages.length > 0) parts.push(`${verb} ${list(pages)}`);
  };
  say(m.update, changes.changed);
  say(m.add, changes.added);
  say(m.remove, changes.removed);
  const pictures = changes.added.filter((path) => path.startsWith('media/')).length;
  if (pictures > 0) parts.push(`${m.add} ${m.pictures(pictures)}`);
  if (parts.length === 0) {
    const all = [...changes.added, ...changes.changed, ...changes.removed];
    const onlyReadme = all.length > 0 && all.every((path) => path === 'README.md');
    parts.push(`${m.update} ${onlyReadme ? m.readme : m.files}`);
  }
  return parts.join('; ');
}
