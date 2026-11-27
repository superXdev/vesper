# syntax=docker/dockerfile:1
# Vesper images, built from the repo root:
#   --target api  the HTTP API, the research worker and the migrations (TypeScript run through tsx, no build step)
#   --target web  the Vue app as static files behind nginx, which also proxies /api to the api service
# docker-compose.yml builds both: `docker compose --profile app up -d --build`.

ARG NODE_VERSION=24.12
ARG PNPM_VERSION=10.28.1

# ---- Shared: pnpm plus every workspace manifest -------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV CI=true npm_config_store_dir=/pnpm/store
RUN npm install --global pnpm@${PNPM_VERSION} && npm cache clean --force
WORKDIR /app
# Manifests only, so the install layers stay cached until a package.json or the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/cli/package.json apps/cli/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/

# ---- api: production dependencies of the API and the packages it uses ---------------------
FROM base AS api-deps
RUN --mount=type=cache,id=vesper-pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod --filter "@vesper/api..."

FROM node:${NODE_VERSION}-bookworm-slim AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 VESPER_CACHE_DIR=/data/cache
WORKDIR /app
COPY --from=api-deps /app ./
COPY packages/core packages/core
COPY packages/db packages/db
COPY apps/api apps/api
# The response cache saves paid API credits across runs; mount a volume here to keep it.
RUN mkdir -p /data/cache && chown node:node /data/cache
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# Override the command for the other roles:
#   worker:     node_modules/.bin/tsx src/worker.ts
#   migrations: node_modules/.bin/tsx ../../packages/db/src/migrate.ts
CMD ["node_modules/.bin/tsx", "src/index.ts"]

# ---- web: build the static app, serve it with nginx --------------------------------------
FROM base AS web-build
RUN --mount=type=cache,id=vesper-pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter "@vesper/web..."
COPY packages/core packages/core
COPY apps/web apps/web
# Type-checking is the job of `pnpm type-check` in development and CI; the image only bundles.
RUN pnpm --filter @vesper/web build-only

FROM nginx:1.29-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1/"]
