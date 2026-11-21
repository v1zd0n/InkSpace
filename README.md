# Sketch Site Builder

Достъпен конструктор на сайтове: **нарисувайте сайта си, кажете го с глас или отговорете на
няколко въпроса и получете истински, достъпен сайт**, който редактирате и публикувате. Направен
е за хора, които не пишат код, и за хора, които не ползват мишка: всичко работи с клавиатура и
екранен четец (WCAG 2.2 AA).

_An accessible website builder: draw, speak or answer a few questions and get a real site you
can edit and publish. The rest of this page is in Bulgarian; the code and its comments are in
English._

## Какво може

- **Рисунка → страница.** Скица с мишка, пръст, писалка или с клавиатура (палитра с форми)
  става блокове: разпознаване на форми ($P и ShortStraw), правила за смисъла и подредба с
  XY-cut. Снимка на скица на хартия се чете с OpenCV (`services/vision`).
- **Съветник и пет темплейта.** Няколко въпроса, по един на екран, и сайтът е готов.
- **Охлювът, AI помощникът.** Прави цял сайт от идея, като пита, когато му липсва нещо,
  предлага промени, които приемате или отменяте, и рисува картините на сайта пред вас.
- **Редактор.** Преглед на живо, дърво на блоковете, панел със свойства, цветове с проверка на
  контраста, теми, изгледи за компютър, таблет и телефон, отмяна, автоматично запазване и работа
  без връзка.
- **Глас.** Команди на български и английски, „Опиши страницата“ на глас.
- **Управление.** Публикуване и връщане на версия, формуляри и съобщения, SEO, собствен домейн,
  посещения, екип с роли, блог, ключове за API и уебкуки.
- **Режими на показване.** Големи бутони, висок контраст, четлив шрифт, по-малко движение,
  прост език, тъмна тема.

## Бърз старт (без сървър и без база)

Нужни са **Node.js 24** и **pnpm** (`corepack enable`).

```sh
pnpm install
pnpm dev
```

Студиото е на http://localhost:5173 и работи срещу вградено примерно API (MSW), така че не са
нужни база данни или Docker. Влезте с **`demo@primer.bg` / `demo-parola`** или си направете
профил.

Охлювът отговаря, когато в `.env` има безплатни ключове (копирайте `.env.example` в `.env`):

- `GROQ_API_KEY` от https://console.groq.com/keys разбира и пише;
- `HORDE_API_KEY` от https://aihorde.net/register рисува картините.

Без тях студиото работи напълно, само охлювът казва, че не е свързан.

## Цялото приложение локално (с истинското API)

```sh
cp .env.example .env                 # сменете паролите
docker compose up -d db storage      # PostgreSQL с pgvector и хранилище за файлове
pnpm --filter @ssb/api db:seed       # миграции и тестови профили
pnpm --filter @ssb/api dev           # API на http://127.0.0.1:3000/api (документация: /api/docs)
```

После в `.env` сложете `VITE_REAL_API=true` (без проект в Supabase и `SUPABASE_STAND_IN=true`)
и пуснете `pnpm --filter @ssb/studio dev`. Подробно: [docs/tooling.md](docs/tooling.md).

### Тестови профили (по един за всяка роля)

| Роля   | Имейл              | Парола          | Може                                        |
| ------ | ------------------ | --------------- | ------------------------------------------- |
| owner  | `owner@primer.bg`  | `owner-parola`  | всичко                                      |
| editor | `editor@primer.bg` | `editor-parola` | да чете и променя страници, да връща версии |
| viewer | `viewer@primer.bg` | `viewer-parola` | само да чете                                |

Посетителят на публикуван сайт няма нужда от профил. Паролите са публични, затова seed-ът
отказва да работи с `NODE_ENV=production`.

## На сървър

Цялото приложение на един сървър с Docker Compose и Caddy (HTTPS и за публикуваните сайтове):
`docker-compose.prod.yml`, стъпка по стъпка в [docs/hosting.md](docs/hosting.md).

## Проверки

```sh
pnpm turbo lint typecheck test build    # същото като CI
pnpm --filter @ssb/studio e2e           # браузърни тестове с axe (веднъж преди това:
                                        # pnpm --filter @ssb/studio exec playwright install chromium)
pnpm check:licences                     # всички зависимости са със свободни лицензи
```

CI (GitHub Actions) пуска при всяка промяна форматиране, lint, типове, unit и интеграционни
тестове срещу истински PostgreSQL, браузърни тестове с axe на всеки екран, тестовете на
`services/vision` и проверка за тайни. Всяка нощ се мери точността на разпознаването на
рисунки ([docs/accuracy](docs/accuracy)).

## Устройство

| Папка              | Какво е                                                                   |
| ------------------ | ------------------------------------------------------------------------- |
| `apps/studio`      | студиото (React + Vite): редактор, съветник, рисуване, управление         |
| `packages/schema`  | форматът на страниците и операциите (всяка промяна има обратна операция)  |
| `packages/blocks`  | блоковете и техният HTML и CSS, еднакви в редактора и в публикувания сайт |
| `packages/sketch`  | разпознаване на рисунки и подредба                                        |
| `packages/a11y`    | достъпност: обявяване, контраст, описание на страницата                   |
| `packages/voice`   | гласови команди                                                           |
| `services/api`     | REST API (Fastify, PostgreSQL, Drizzle), документирано с OpenAPI          |
| `services/build`   | компилаторът на сайтове и SEO                                             |
| `services/deploy`  | публикуване (поддомейн, ZIP, Netlify, Vercel, GitHub Pages)               |
| `services/runtime` | формулярите и посещенията на публикуваните сайтове                        |
| `services/agent`   | охлювът: разговор, сайт от идея, рисуване                                 |
| `services/vision`  | снимки на скици на хартия (Python, FastAPI, OpenCV)                       |

Повече: [docs/layout.md](docs/layout.md), решенията в [docs/decisions.md](docs/decisions.md),
дневникът в [docs/devlog.md](docs/devlog.md), достъпността в
[docs/accessibility-statement.md](docs/accessibility-statement.md).

## Лиценз

[GNU GPL v3](LICENSE). Всички зависимости са с лицензи, съвместими с GPL; шрифтовете са под SIL
OFL 1.1 ([docs/fonts.md](docs/fonts.md)).
