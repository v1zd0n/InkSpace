# The public web server: Caddy with the built studio. It serves the studio, passes /api and
# /media to the API, the runtime's address to the runtime, and every published site (our
# subdomains and own domains) to the API, with HTTPS certificates from Let's Encrypt.
FROM node:24-slim AS studio

RUN npm install --global pnpm@12.10.1
WORKDIR /app
COPY . .
# pnpm's store is kept in Docker's build cache, so a rebuild after a code change links the
# packages it already has instead of downloading them all again.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@ssb/studio..." --ignore-scripts \
    --store-dir /pnpm/store --package-import-method copy

# The Supabase project the studio signs people in with. Both values reach every browser (they
# are meant to); without them the studio would fall back to its development stand-in.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" \
    || (echo "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env" && exit 1)
RUN pnpm --filter @ssb/studio build

FROM caddy:2.10-alpine
COPY docker/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=studio /app/apps/studio/dist /srv/studio
