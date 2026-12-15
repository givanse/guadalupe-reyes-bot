FROM node:22-bookworm-slim AS build

USER root
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build \
  && npm prune --omit=dev \
  && node --input-type=module -e "import { createRequire } from 'node:module'; const Database = createRequire(import.meta.url)('better-sqlite3'); const db = new Database(':memory:'); db.close();"

FROM node:22-bookworm-slim

USER root
ENV NODE_ENV=production
ENV DATA_DIR=/data
ENV NODE_OPTIONS=--max-old-space-size=256

WORKDIR /app

COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY drizzle ./drizzle

RUN mkdir -p /data && chown node:node /data

USER node
VOLUME /data
CMD ["node", "dist/index.js"]
