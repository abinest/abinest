# Proposal

## Why

The panel ships as a second image whose nginx only serves static files and forwards `/api`, `/socket.io` and `/livekit` to the API. Self-hosters have to run, configure and upgrade two services for one application. Serving the panel from the API leaves one image and one service, and removes the proxy and runtime configuration that exist only because the two are separate.

## What Changes

- The API serves the built panel from its own origin, with history-mode fallback, cache headers and precompressed responses. It serves the panel only when a panel build is present, so local development keeps using Vite.
- **BREAKING**: nginx, the panel image, the `panel` service and its variables (`API_BASE_URL`, `API_PROXY_TARGET`, `APP_ENV`, `PANEL_API_BASE_URL`, `PANEL_API_PROXY_TARGET`, `PANEL_PORT`, `PANEL_IMAGE`) are removed. The panel can no longer be hosted apart from the API.
- **BREAKING**: one image named `abinest` replaces the `api` and `panel` images. Releases publish `ghcr.io/abinest/abinest`, snapshots publish `ghcr.io/abinest/abinest-snapshot`, and `ABINEST_IMAGE` replaces `API_IMAGE`. The Compose and Swarm service keeps the name `api`.
- **BREAKING**: the application is reached on port `3000` instead of `8080`. Compose publishes `3000:3000`, and the Swarm stack drops its `8080` publication.
- The API proxies LiveKit signaling under `/livekit/` to `LIVEKIT_URL`. It forwards only signaling paths, and it does not pass cookies in either direction. nginx forwarded every path and every header.
- `LIVEKIT_PUBLIC_URL` is removed. The panel connects to `/livekit` on the page's origin, and a call media connection carries only a token. Calls need three variables instead of four. No release has shipped `LIVEKIT_PUBLIC_URL`.
- The panel's runtime configuration is removed: `env.js`, `window.__ENV__`, `VITE_API_BASE_URL`, `VITE_WS_BASE_URL` and `apps/panel/.env.example`. The panel uses fixed same-origin paths.
- A panel tab left open across a deploy reloads when a part of the old build can no longer be loaded and the server serves a different build.
- WebSocket upgrade requests for unknown paths are closed by the API.

No persisted data changes: no Prisma schema, migration or backfill work.

Out of scope: security response headers, TURN/TLS for networks that allow only port 443, whether `CORS_ORIGINS` should stay required in production, and the nginx image of the `abinest/docs` site.

## Capabilities

### New Capabilities

- `panel-hosting`: how the API serves the panel from its own origin, including routing, caching, compression, the panel's same-origin paths and recovery after a new build is deployed.
- `app-distribution`: how the application is packaged as one image, published, and run with Compose and Swarm.

### Modified Capabilities

- `voice-calls`: LiveKit configuration drops to three variables, the media connection no longer carries a URL, signaling goes through an API proxy, and the Compose, Swarm and development requirements follow.

## Impact

- **API**: `apps/api/src/main.ts`, new static serving, signaling proxy and upgrade routing code, `config/env.schema.ts`, `config/app-config.service.ts`, `calls/livekit.client.ts`, the realtime gateway options, and a new `sirv` dependency.
- **Contracts**: `callConnectionSchema` loses `url`.
- **Panel**: `config/runtime-env.ts`, `public/env.js`, `index.html`, `env.d.ts`, `vite.config.ts`, the API and Socket.IO base URLs, `lib/call-media.ts`, the app bootstrap, and a precompression build step.
- **Packaging and CI**: `infra/docker/` (the `panel/` directory is deleted), and the `release`, `snapshot`, `cleanup-snapshots` and `build` workflows.
- **Docs and release notes**: root and app READMEs, `CONTRIBUTING.md`, `RELEASING.md`, changesets, and the self-hosting pages in `abinest/docs`.
- **Existing installations**: they must remove the `panel` service, switch to the `abinest` image and point their domain or users at port `3000` of `api`. The old GHCR packages are not deleted by this change.
