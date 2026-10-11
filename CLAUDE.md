# Sketch Site Builder

Accessible website builder: draw a sketch (or speak), get a real site you can edit and publish.

## Stack

- pnpm workspaces + Turborepo, Node.js 24, TypeScript (strict)
- apps/studio: Vite + React
- services: Node (Fastify, PostgreSQL + Drizzle later); services/vision: Python, added later
- Vitest, ESLint (flat config), Prettier, lefthook

## Commands

- `pnpm install` - install everything
- `pnpm dev` - run dev servers
- `pnpm turbo lint typecheck test build` - full check (same as CI)
- `pnpm test` / `pnpm lint` / `pnpm typecheck` / `pnpm build`
- `pnpm format` / `pnpm format:check`
- One package: `pnpm --filter @ssb/<name> test`

## Rules

- Every page change goes through operations from packages/schema. Never mutate pages directly.
- Every UI element works by keyboard and screen reader (WCAG 2.2 AA).
- Every new function gets a test. Run tests before saying a task is done.
- Licence GPL v3: only add MIT / BSD / Apache-2.0 / ISC / GPL-compatible dependencies. Fonts are assets and may use the SIL OFL 1.1 (docs/fonts.md). `pnpm check:licences` checks it, also in CI.
- UI text in Bulgarian (via translation keys); code and comments in English.
- Small commits. Never edit packages/schema unless the task says so.

## More

- Folder layout and owners: docs/layout.md
- Tooling details: docs/tooling.md
- Each package has a SPEC.md - read it before changing the package.
