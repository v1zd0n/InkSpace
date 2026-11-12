# Repository layout

Monorepo: pnpm workspaces + Turborepo. Owners: Student A = @Viktor-Nedev, Student B = @v1zd0n.

```
apps/
  studio/            # A: the web app (editor, drawing canvas, wizard, management screens, chat panel)
packages/
  schema/            # SHARED: page format (block tree), 5 operations + inverses, validation, design tokens
  blocks/            # SHARED: block library, defineBlock(), auto-registry, HTML renderers, CSS generator
  sketch/            # A: stroke cleanup, shape recognizer ($P, ShortStraw), meaning rules, layout inference (XY-cut)
  paint/             # A: the paint mode's tools as drawing instructions, the bucket, selections, history, colours
  a11y/              # A: accessibility helpers (announce(), describePage())
  voice/             # A: voice command grammar and speech helpers
  collab/            # A: drawing together: room messages (checked), live pace, step order, shared sketch
  pages/             # A: the pages of a site and the menu that joins them (used by api and the studio)
  content/           # B: blog/content model shared by api and build
services/
  api/               # B: Fastify REST API - users, projects, pages, versions, assets (PostgreSQL + Drizzle)
  runtime/           # B: public endpoints for published sites (forms, feature modules, analytics)
  build/             # B: compiler block tree -> static HTML/CSS/JS + SEO files
  deploy/            # B: hosting adapters (own subdomain, Cloudflare, Vercel, FTP/SFTP, Netlify, GitHub Pages, ZIP)
  agent/             # B: AI assistant (tools that emit operations) + RAG (pgvector)
  vision/            # A: Python FastAPI + OpenCV service for photos of paper sketches (A22)
supabase/            # A: Supabase project (accounts, profiles, friends, drawing together): migrations
docs/                # NOIT documentation, devlog, decisions, specs
```

Rules

- Every package has a SPEC.md (copy docs/SPEC_TEMPLATE.md).
- packages/schema and packages/blocks change only in small PRs labelled `shared`, reviewed by both.
- Internal packages export TypeScript source directly (no build step); apps and services compile them.
