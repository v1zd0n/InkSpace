# Dev log

Newest first. 2-3 lines per finished task: what, decisions, what was hard.

## 2026-10-10

- A1 Studio shell: routes for login, registration, projects, editor, management and wizard; editor frame (top bar, blocks panel, preview, settings); i18next (bg default, en); Zustand stores; typed API client from a first OpenAPI draft (docs/api/openapi.yaml) with MSW mocks; skip link, landmarks, focus on the h1 after every navigation. Playwright + axe scan of every route: no violations.
- Decided: auth checks as React Router middleware; happy-dom instead of jsdom for unit tests; ESLint blocks literal UI text.
- Hard: brand-new library versions (MSW 3 renamed `onUnhandledRequest`, jest-dom types needed vitest inside the studio) and pnpm refusing packages published the same day.

## 2026-10-09

- Repository created, docs/layout.md and docs/tooling.md written, scaffold PR opened.
