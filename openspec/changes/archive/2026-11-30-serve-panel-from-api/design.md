# Design

## Context

See `proposal.md` for motivation. The current state that shapes the approach:

- `infra/docker/panel/nginx.conf.template` serves the SPA, sets cache headers and gzip, and proxies `/api/`, `/socket.io/` and `/livekit/`. For `/livekit/` it strips the prefix and forwards every path and header.
- `apps/api/src/main.ts` is a Nest application on Express. Nest registers its module middleware, including the `pino-http` request logger, at `init()`, which `listen()` calls. `app.use()` and `app.useBodyParser()` calls made before that run first.
- The realtime gateway is Socket.IO on `/socket.io`. Its engine closes any other upgrade request after one second if nothing has been written to the socket.
- The API compiles to CommonJS, and its Jest suites load modules as CommonJS.
- `livekit-client` builds its addresses by appending `rtc`, `rtc/v1` and `validate` to the path of the URL it is given, so a path prefix such as `/livekit` works.
- Vite wraps every dynamic `import()` in its preload helper, including the plugin loader's `import(/* @vite-ignore */ url)`. The current build contains that wrapped call. A failing plugin script therefore fires `vite:preloadError` too.
- Release `0.1.0` shipped the panel image. Voice calls, and so `LIVEKIT_PUBLIC_URL`, are not in any release.

## Goals / Non-Goals

**Goals:**

- One Node process replaces nginx without losing its routing and caching behavior.
- The development setup exercises the same signaling proxy as production.
- The new request handling is testable without a database.

**Non-Goals:**

- A general-purpose reverse proxy. The proxy has one configured target and one path family.
- Changing how plugin UI assets, uploads or API responses are served.
- Configurable panel location, base path or CDN hosting.

## Overview

```mermaid
flowchart TD
  B[Browser] -->|HTTP| H[Node HTTP server :3000]
  B -->|WebSocket upgrade| U{upgrade router}
  H -->|"/socket.io/"| S[Socket.IO engine]
  H -->|everything else| X{Express chain}
  X -->|"/livekit"| P[signaling proxy]
  X -->|"GET or HEAD outside /api, /socket.io, /livekit"| F{panel files}
  X -->|"/api and the rest"| N[Nest pipeline and routes]
  F -->|"/assets/*"| A[exact file or 404]
  F -->|other paths| I[file, else index.html]
  U -->|"/socket.io/"| S
  U -->|"/livekit/"| P
  U -->|other| C[404 and close]
  P -->|"allowed /rtc path, no cookies"| L[LiveKit at LIVEKIT_URL]
  P -->|"disabled or other path"| E[404]
  B <-->|"media: UDP 7882, TCP 7881"| L
```

```mermaid
sequenceDiagram
  participant T as Open tab (old build)
  participant R as Router
  participant API as API (new build)
  T->>R: navigate to /time
  R->>API: import old chunk
  API-->>R: 404
  R-->>T: vite:preloadError (pending target /time)
  T->>API: GET / (no-store)
  API-->>T: index.html
  alt entry script differs from the running one
    T->>API: full page load of /time
  else same build or unreadable
    T->>T: no reload, the import error surfaces as before
  end
```

## Decisions

### D1. Panel files and the proxy run as plain middleware ahead of Nest

New code lives in `apps/api/src/web/` and is wired by one function that `main.ts` calls on the application before `registerWebhookBodyParser`, `cookieParser`, CORS and `listen()`. It takes the app and a small config object, so tests can attach it to a bare Nest application.

This order matters twice. The proxy needs the unread request stream, before any body parser. And because the request logger is registered later, at `init()`, proxied requests never reach it, so join tokens in the query string are not logged. A test asserts this.

A Nest controller or module middleware was rejected: both run after the body parser and the logger, and neither sees upgrade requests.

### D2. `sirv` serves the panel files

`sirv` is added to `@abinest/api` with the package manager. It ships a CommonJS build, serves `.br` and `.gz` siblings, and answers from a file map built at boot, so a request path cannot reach outside the directory.

`@nestjs/serve-static` was rejected: it builds on `express.static`, which does not serve precompressed variants.

- Two instances: one for `/assets/` without fallback, one for everything else with single-page fallback.
- `sirv`'s default fallback exclusions are turned off (`ignores: false`). By default it skips any path with a file extension, which nginx did not do. The reserved prefixes are checked by this code instead, on the lowercased path, because Express matches routes without regard to case.
- Only `GET` and `HEAD` reach `sirv`; it does not check the method itself.
- `etag` is on and `dev` is off. `Cache-Control` is set per path through `setHeaders`.

The directory is `public/` under the API package root, resolved the way `pluginsDir` is. Panel serving is on only when it contains `index.html`, and the boot log says which case applies. No environment variable is added: the image is the only producer of that directory.

### D3. Compression happens at build time

A script under `apps/panel/scripts/`, run at the end of the panel `build` script, writes Brotli and gzip siblings with `node:zlib`. It needs no new dependency. Compressing at request time was rejected because it spends CPU on every response and invites compressing API responses too. A Vite compression plugin was rejected as a dependency for a few lines of code.

### D4. The signaling proxy is written on `node:http` and `node:https`

The proxy has one target and two operations: forward a request, and join two sockets after an upgrade.

Alternatives: `httpxy` is published as ESM only, which does not fit the CommonJS API and its Jest setup. `http-proxy-middleware` has a reported difference between HTTP and upgrade requests in how it strips the mount path, which is exactly the part that must be right here.

- **Path check:** parse `http://signaling.invalid` plus the path after `/livekit`, which resolves `.`, `..` and their percent-encoded forms. The resulting pathname must match `^/rtc(/[A-Za-z0-9]+)*/?$`, which allows future protocol versions and excludes any remaining encoding. The upstream path is the base path of `LIVEKIT_URL`, then that pathname, then the original query text, untouched.
- **Why only `/rtc`:** LiveKit serves its server API on the same port. It needs a token signed with the API secret, but browsers never need it, so it is not exposed. The API itself calls `LIVEKIT_URL` directly.
- **Request headers:** drop `cookie`, `host` and hop-by-hop headers, including any named in `Connection`; add the upgrade headers back for upgrades. With `host` removed, Node derives both `Host` and the TLS server name from the target. Append the peer address to `X-Forwarded-For` and set `X-Forwarded-Proto` when absent, as nginx did.
- **Response headers:** drop `set-cookie`. A same-origin upstream response could otherwise overwrite the session cookie.
- **Upgrades:** relay the upstream `101` and both `head` buffers, then pipe both ways. A non-`101` answer is relayed and the socket closed. Error and close handlers are attached to the client socket before the upstream request starts; either side ending destroys the other.
- **Timeouts:** 10 seconds until the upstream response or upgrade, then no idle timeout.
- **Logging:** log only the error code. Never the request URL, headers or error object.

`LIVEKIT_URL` is now both the API's address for LiveKit and the proxy target, with `ws` mapped to `http` and `wss` to `https`.

### D5. One upgrade router, and Socket.IO stops closing other upgrades

The gateway options set `destroyUpgrade: false`, which Socket.IO passes to its engine. One `upgrade` listener then covers the rest: it ignores URLs starting with `/socket.io/` (the same prefix test the engine uses), sends `/livekit/` to the proxy and answers anything else with `404`.

Raising `destroyUpgradeTimeout` instead was rejected: a slow LiveKit would still race it, and unknown upgrades would stay open longer. A future WebSocket endpoint on another path must be added to the router.

### D6. The panel's addresses become constants

`config/runtime-env.ts`, `public/env.js`, the script tag in `index.html`, the related types in `env.d.ts`, the test setup stub and `apps/panel/.env.example` are deleted. The API base is `/api/v1`, and the Socket.IO client connects to the relative namespace `/rooms`.

`CallConnection` carries only `token`, so `lib/call-media.ts` builds the signaling URL from `window.location`. Returning a constant path from the API was rejected: it can never vary.

The Vite server forwards `/livekit` to the API on port 3000 with WebSocket support and no rewrite, not straight to LiveKit.

### D7. Reload only when the served build changed

The panel listens for `vite:preloadError` and does not call `preventDefault()`, so the failed import still rejects and the router and plugin loader behave as before. It then fetches `/` with `cache: "no-store"` and compares the `src` of the module script under `/assets/` with the one in the running document. Only a difference triggers `location.assign()`. The target is the pending navigation, which the router records in `beforeEach` and which must be read synchronously in the event handler, or the current address. Concurrent failures share one check.

The usual recipe, reload on the event with a `sessionStorage` guard against loops, was rejected. It would reload the page for a broken plugin script (see Context) and send an offline tab to the browser's error page. Comparing builds needs no stored state and cannot loop, because after the reload the running and served builds match.

This relies on the entry file name changing whenever any lazy chunk changes, which follows from the entry referring to hashed chunk names, directly or through parent chunks.

### D8. One Dockerfile, one image

`infra/docker/api/Dockerfile` stays where it is and builds `abinest`. It prunes for `@abinest/api` and `@abinest/panel` together, builds both, and copies the panel `dist` to `/app/public` in the runtime stage, next to the `pnpm deploy` output. The panel does not become a package dependency of the API.

The installed Turbo (2.11.7) accepts several packages in `turbo prune`. The Dockerfile pins an older Turbo, so a real image build is the check.

The release and snapshot workflows lose their service matrix and use `ghcr.io/${{ github.repository }}` and the same with `-snapshot`. The cleanup workflow targets the `<repository>-snapshot` container package.

Compose publishes a fixed `3000:3000`. The service keeps the name `api`, which the LiveKit webhook URL in `livekit.yaml` depends on.

## Risks / Trade-offs

- [Restarting or redeploying the API now drops signaling connections that nginx used to hold] → Media flows directly, and the LiveKit client tries to reconnect. Document that an API update can interrupt calls.
- [Signaling shares the API event loop] → Signaling is low volume and media does not pass through. No separate process.
- [A later `livekit-client` uses a path outside `/rtc`] → The proxy would answer `404`. The tests list the paths the installed client builds, and the rule already allows new segments under `/rtc`.
- [A remote LiveKit, such as LiveKit Cloud, is reached from the API's location] → The browser cannot pick a nearer signaling edge. Accepted; media still goes directly.
- [`trust proxy` is `1`, and without a reverse proxy in front a client can forge `X-Forwarded-For`] → It affects only the recorded session IP. Update the stale nginx comment; changing the setting is out of scope.
- [A reload after a deploy loses unsaved input, and would end a call held by that tab] → It happens only when the tab already failed to load code, and the existing unload confirmation still applies to a call.
- [The new GHCR packages start with their own visibility and access settings] → Check them after the first publish, before pointing installations at the image.
- [Mistakes in a hand-written proxy] → Integration tests run it against a local fake upstream, covering paths, headers, cookies, failures, timeouts and both close directions.

## Migration Plan

For an existing installation:

1. Take the new Compose or Swarm file and env example. Set `ABINEST_IMAGE`; remove `API_IMAGE`, `PANEL_IMAGE`, `PANEL_PORT`, `PANEL_API_BASE_URL`, `PANEL_API_PROXY_TARGET` and `APP_ENV`.
2. Point the reverse proxy or domain at `api` port `3000`. Without a proxy, users open port `3000`, and `CORS_ORIGINS` is updated to match.
3. Redeploy, removing the orphaned service: `docker compose up -d --remove-orphans`, or `docker stack deploy --prune`.

Rollback: redeploy the previous Compose or Swarm file with the previous two images. This change touches no data.

## Manual verification

- With the Compose `calls` profile behind HTTPS, two users complete a call, and the signaling socket goes to `/livekit` on the page's origin.
- With a tab left open, deploy a different panel build and navigate to an unvisited page; the tab loads it from the new build.
- Upload a file larger than 1 MB.
