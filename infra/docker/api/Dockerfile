# syntax=docker/dockerfile:1.7

# Production image of abinest: the api, which also serves the panel.
# Build from the monorepo root:
#   docker build -f infra/docker/api/Dockerfile -t abinest .
#
# Skip boot-time migrations:
#   docker run -e skip_migration=true ...

ARG NODE_VERSION=22.23.1
ARG PNPM_VERSION=10.32.1
ARG TURBO_VERSION=2.3.3

# -----------------------------------------------------------------------------
# builder — prune, install, compile, assemble production package
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS builder

ARG PNPM_VERSION
ARG TURBO_VERSION

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    TURBO_TELEMETRY_DISABLED=1 \
    # Dummy URL so prisma.config.ts can load during `prisma generate` (no DB needed).
    DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build?schema=public" \
    CI=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    openssl \
    python3 \
    make \
    g++ \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare "pnpm@${PNPM_VERSION}" --activate \
  && npm install -g "turbo@${TURBO_VERSION}"

WORKDIR /app

COPY . .

RUN turbo prune @abinest/api @abinest/panel --docker

# Install, then overlay source (cache-friendly order).
WORKDIR /app/out/json
# turbo prune drops root-only package snapshots while leaving importer refs; use the full lockfile.
RUN cp /app/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile \
  && cp -a /app/out/full/. /app/out/json/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm turbo run build --filter=@abinest/api... --filter=@abinest/panel...

# Self-contained production package (includes prisma CLI for migrate-on-boot).
RUN pnpm --filter=@abinest/api deploy --prod --legacy /prod/api

# -----------------------------------------------------------------------------
# runner — minimal runtime, non-root, migrate-on-boot entrypoint
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS runner

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs --create-home nestjs

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    PATH="/app/node_modules/.bin:$PATH"

COPY --from=builder --chown=nestjs:nodejs /prod/api ./
# The api serves the panel from this directory (AppConfigService.panelDir).
COPY --from=builder --chown=nestjs:nodejs /app/out/json/apps/panel/dist ./public
COPY --chmod=755 infra/docker/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Runtime data: registry-installed plugins live in /app/data/plugins (the default PLUGINS_DIR).
# A fresh named volume copies this directory, ownership included, on first mount.
RUN mkdir -p /app/data/plugins && chown -R nestjs:nodejs /app/data
VOLUME ["/app/data"]

USER nestjs

EXPOSE 3000

# TCP probe — replace with HTTP /api/health/live once the health module lands.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "require('net').createConnection({port:Number(process.env.PORT)||3000,host:'127.0.0.1'}).on('connect',function(){this.end();process.exit(0)}).on('error',function(){process.exit(1)})"]

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/src/main.js"]
