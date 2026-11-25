# syntax=docker/dockerfile:1.7

# Production image for @abinest/panel (Vue 3 SPA).
# Build from the monorepo root:
#   docker build -f infra/docker/panel/Dockerfile -t abinest-panel .
#
# Runtime (defaults suit Swarm: same-origin /api/v1 → service `api:3000`):
#   docker run -e APP_ENV=production -p 8080:8080 abinest-panel

ARG NODE_VERSION=22.23.1
ARG PNPM_VERSION=10.32.1
ARG TURBO_VERSION=2.3.3
ARG NGINX_VERSION=1.27-alpine

# -----------------------------------------------------------------------------
# builder — prune, install, compile static assets
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS builder

ARG PNPM_VERSION
ARG TURBO_VERSION

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    TURBO_TELEMETRY_DISABLED=1 \
    CI=1 \
    # Build-time placeholder; runtime uses /env.js (default same-origin /api/v1).
    VITE_API_BASE_URL="/api/v1"

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare "pnpm@${PNPM_VERSION}" --activate \
  && npm install -g "turbo@${TURBO_VERSION}"

WORKDIR /app

COPY . .

RUN turbo prune @abinest/panel --docker

WORKDIR /app/out/json
# turbo prune drops root-only package snapshots while leaving importer refs; use the full lockfile.
RUN cp /app/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile \
  && cp -a /app/out/full/. /app/out/json/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm turbo run build --filter=@abinest/panel...

# -----------------------------------------------------------------------------
# runner — nginx SPA + /api proxy; entrypoint writes env.js + renders nginx conf
# -----------------------------------------------------------------------------
FROM nginx:${NGINX_VERSION} AS runner

# jq for env.js; gettext (envsubst) ships with the official nginx image.
RUN apk add --no-cache jq \
  && rm -rf /usr/share/nginx/html/* \
  && mkdir -p /etc/nginx/templates \
  && chown -R nginx:nginx /usr/share/nginx/html

COPY infra/docker/panel/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=builder --chown=nginx:nginx /app/out/json/apps/panel/dist/ /usr/share/nginx/html/
COPY --chmod=755 infra/docker/panel/docker-entrypoint.sh /docker-entrypoint.sh

ENV API_BASE_URL="/api/v1" \
    API_PROXY_TARGET="http://api:3000" \
    APP_ENV="production"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/env.js >/dev/null || exit 1

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
