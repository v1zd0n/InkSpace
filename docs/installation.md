# Инсталация и стартиране

InkSpace е уеб приложение. За да го ползвате, не е нужна инсталация: отворете
https://inkspace.app (вижте [online-addresses.md](online-addresses.md)). Тук е описано как се
пуска от изходния код.

## 1. Само студиото (най-бързо, без сървър)

Нужни са **Node.js 24** и **pnpm** (`corepack enable`).

```sh
git clone https://github.com/v1zd0n/InkSpace.git
cd InkSpace
pnpm install
pnpm dev
```

Отворете http://localhost:5173. Студиото работи срещу вградено примерно API (MSW) с готови
сайтове: влезте с `demo@primer.bg` / `demo-parola` или си направете профил. Публикуваният
пробен сайт се показва на http://127.0.0.1:4000/.

Охлювът (асистентът) иска два безплатни ключа в `.env` (копие на `.env.example`):
`GROQ_API_KEY` за разговора и `HORDE_API_KEY` за картините. Без тях всичко друго работи.

## 2. Цялото приложение локално

Нужен е още Docker (или Podman) с Compose.

```sh
cp .env.example .env                 # сменете паролите
docker compose up -d db storage      # PostgreSQL с pgvector и S3 хранилище
pnpm --filter @ssb/api db:seed       # миграциите и тестовите профили
pnpm --filter @ssb/api dev           # API на http://127.0.0.1:3000/api, документация на /api/docs
```

После сложете `VITE_REAL_API=true` и `SUPABASE_STAND_IN=true` в `.env` и пуснете
`pnpm --filter @ssb/studio dev`. Снимките на скици на хартия иска и услугата vision:
`docker compose --profile vision up -d vision`.

## 3. На сървър

```sh
cp .env.example .env    # домейните, паролите и ключовете от частта „Production“
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

DNS записите, HTTPS, резервните копия и отстраняването на проблеми: [hosting.md](hosting.md).

## Проверка, че всичко работи

```sh
pnpm turbo lint typecheck test build   # същото като CI
pnpm --filter @ssb/studio e2e          # браузърните тестове с axe
```

## Деинсталация

- Локално: изтрийте папката на хранилището. С Docker също `docker compose down -v`, което маха
  контейнерите и данните им.
- В браузъра: ако студиото е инсталирано като приложение (PWA), махнете го от менюто на
  браузъра („Деинсталиране“), а данните на сайта от настройките му.
- Профил на inkspace.app: „Профил“ → „Изтрий профила“ изтрива профила и всички данни на
  сървъра (сайтове, снимки, публикувани страници).
