# The API (services/api) with the runtime of published sites next to it (forms, visits).
# Built from the repository root: docker compose -f docker-compose.prod.yml build api
FROM node:24-slim

RUN npm install --global pnpm@12.10.1
WORKDIR /app

# The workspace's packages and services; the studio is not needed here.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY services ./services
# Only the API and the workspace packages it uses; our own lifecycle scripts (lefthook) are
# for development, but one of them generates the blocks' registry (registry.gen.ts, not in
# git), so that one runs here by hand.
# pnpm's store is kept in Docker's build cache, so a rebuild after a code change links the
# packages it already has instead of downloading them all again.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@ssb/api..." --ignore-scripts \
    --store-dir /pnpm/store --package-import-method copy \
  && node packages/blocks/scripts/generate-registry.mjs

ENV NODE_ENV=production \
    API_HOST=0.0.0.0
EXPOSE 3000 3002
WORKDIR /app/services/api
# Brings the database to the latest migration, then starts the API and the runtime.
CMD ["sh", "-c", "pnpm db:migrate && exec pnpm start"]
