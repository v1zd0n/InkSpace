# The snail's server (services/agent): the assistant's chat, a whole site from an idea and the
# pictures of a site. Only the API talks to it (AGENT_URL); it has no port of its own outside.
# Built from the repository root: docker compose -f docker-compose.prod.yml build agent
FROM node:24-slim

RUN npm install --global pnpm@12.10.1
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY services ./services
# Only the agent and the workspace packages it uses. Our own lifecycle scripts are for
# development, but one of them generates the blocks' registry, so that one runs here by hand.
# onnxruntime-node brings its Linux CPU library in the package (the cut-outs need nothing more).
RUN pnpm install --frozen-lockfile --filter "@ssb/agent..." --ignore-scripts \
  && node packages/blocks/scripts/generate-registry.mjs

ENV NODE_ENV=production \
    AGENT_HOST=0.0.0.0 \
    AGENT_PORT=8100
EXPOSE 8100
WORKDIR /app/services/agent
CMD ["pnpm", "start"]
