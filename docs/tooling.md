# Tooling

## Runtime and packages

- Node.js 24 LTS. `.nvmrc` = `24`. `package.json` engines: `"node": ">=24 <25"`.
- `devEngines.runtime` in the root `package.json` pins Node 24 for the project: `pnpm install` downloads it (`onFail: download`) and every `pnpm` script and `pnpm exec` runs on it, even when the computer has another Node installed. Nothing on the system changes.
- pnpm through Corepack. Root `package.json` has `"packageManager": "pnpm@<version>"` (use the version `pnpm -v` prints).
- pnpm workspaces: `apps/*`, `packages/*`, `services/*`.

## Local services (Docker Compose)

- `docker-compose.yml` at the root: PostgreSQL 18 with pgvector (service `db`, port 5432) and RustFS, an S3-compatible file storage (service `storage`, S3 API on port 9000, web console on 9001). Ports are bound to 127.0.0.1 only.
- First time: `cp .env.example .env` and change the passwords. `.env` is never committed.
- `docker compose up -d` starts both, `docker compose ps` shows them as healthy, `docker compose down` stops them (data stays in named volumes).
- `docker/db/*.sql` runs once on a fresh database volume (it enables the `vector` extension).

## The whole app locally

By default `pnpm dev` runs the studio against its mock API (`apps/studio/src/mocks`). To try the real thing, the studio against `services/api` and its database:

1. `docker compose up -d db storage` (and `docker compose --profile vision up -d` for photos of paper sketches).
2. In `.env`: `VITE_REAL_API=true`, and without a Supabase project also `SUPABASE_STAND_IN=true`.
3. `pnpm --filter @ssb/api db:migrate`, then `pnpm --filter @ssb/api dev` (API on 3000, published sites at `http://<name>.localhost:3000/`).
4. `pnpm --filter @ssb/studio dev` (studio on 5173; `/api` and `/media` go to the API).

Sign up in the studio as usual: the stand-in Supabase makes the account, and the API makes its own row for it on the first request. Endpoints the API does not have yet answer 404 in the studio.

## Hosting

- The whole app on one server: `docker-compose.prod.yml`, step by step in [hosting.md](hosting.md).

## Monorepo

- Turborepo. Tasks: build, lint, typecheck, test, dev. `test` and `typecheck` depend on `^build`.
- Internal packages (`packages/*`) export their TypeScript source directly via `exports` -> `./src/index.ts`.

## Language and quality

- TypeScript, strict, shared `tsconfig.base.json` (target ES2023, module/moduleResolution NodeNext for services, Bundler for apps/studio).
- ESLint flat config at the root: @eslint/js recommended, typescript-eslint recommended, eslint-plugin-jsx-a11y (strict) and eslint-plugin-react-hooks for React code, eslint-plugin-i18next (`no-literal-string`) for studio source files, eslint-config-prettier last.
- Prettier: printWidth 100, singleQuote true, trailingComma all.

## Testing

- Vitest for unit tests in every package (`vitest run`).
- Studio: Vitest in happy-dom with Testing Library and MSW (the same mock API as `pnpm dev`).
- Studio browser tests: Playwright + @axe-core/playwright, `pnpm --filter @ssb/studio e2e` (once before: `pnpm --filter @ssb/studio exec playwright install chromium`). On a slow computer add `--workers=1`. In CI since A19 (job "Browser tests with axe"): every screen and dialog with axe, in every accessibility mode, the keyboard-only flows, reflow at 320 px.
- Later: fast-check (A8).

## Git hooks (lefthook)

- pre-commit: `gitleaks protect --staged --redact` (skip with a warning if gitleaks is not installed), Prettier on staged files, ESLint on staged JS/TS files.
- pre-push: `pnpm turbo typecheck`.
- Hooks installed automatically through a `prepare` script.

## CI (GitHub Actions)

- `.github/workflows/ci.yml`: on pull_request and push to main; concurrency group per ref with cancel-in-progress; timeout 15 min; Node 24 with the pnpm cache; `pnpm install --frozen-lockfile`; `pnpm format:check`; `pnpm turbo lint typecheck test build`.
- Second job, "Browser tests with axe": installs Chromium with `playwright install --with-deps chromium` and runs `pnpm --filter @ssb/studio e2e` against the dev server with the mock API (timeout 30 min, one retry on CI); on failure the traces and screenshots are kept as the `playwright-results` artifact for 7 days.
- Third job: gitleaks on full history (`fetch-depth: 0`, gitleaks/gitleaks-action@v2 with GITHUB_TOKEN).
- `.github/dependabot.yml`: weekly, ecosystems npm and github-actions, group minor+patch updates.
- `.github/pull_request_template.md`: What changed / How tested / Accessibility checked / Screenshots.
- `.github/CODEOWNERS`: from docs/layout.md owners.
- Also in CI: `pnpm test:scripts` (tests of the root scripts) and `pnpm check:licences` (production dependencies must have an allowed licence; `scripts/check-licences.mjs`).
- Protecting `main` (step 0.5): the ruleset is in `.github/rulesets/protect-main.json` (pull request with 1 approval, the CI and secret-scan checks, no force pushes, no deletion). Someone with admin rights on the repository applies it once:
  `gh auth login`, then `gh api repos/v1zd0n/sketch-site-builder/rulesets --method POST --input .github/rulesets/protect-main.json`.
  On GitHub Free, rulesets only work on public repositories; while the repository is private it needs GitHub Pro or a Team plan (or the same settings by hand under Settings → Rules).

## Editor

- `.vscode/extensions.json` recommends: ESLint, Prettier, Vitest, Playwright, Docker, EditorConfig, Claude Code.
- `.vscode/settings.json`: format on save with Prettier, ESLint fix on save.

## Project rules for Claude Code (go into CLAUDE.md)

- Every page change goes through operations from packages/schema. Never mutate pages directly.
- Every UI element works by keyboard and screen reader (WCAG 2.2 AA).
- Every new function gets a test. Run tests before saying a task is done.
- Licence GPL v3: only add MIT / BSD / Apache-2.0 / ISC / GPL-compatible dependencies. Fonts are assets and may use the SIL OFL 1.1 (docs/fonts.md). `pnpm check:licences` checks it, also in CI.
- UI text in Bulgarian (via translation keys); code and comments in English.
- Small commits. Never edit packages/schema unless the task says so.
