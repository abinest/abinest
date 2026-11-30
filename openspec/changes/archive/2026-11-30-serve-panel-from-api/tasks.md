# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/serve-panel-from-api` from `main`, not from the current branch, keeping the untracked change directory; verify `git branch --show-current` prints the name and `git log main..HEAD` is empty

## 2. Serve the panel from the API

- [x] 2.1 Add `sirv` to `@abinest/api` with pnpm, and add a panel directory getter (`public/` under the API package root) to `AppConfigService`; verify the lockfile lists it as a direct dependency and a config spec covers the path
- [x] 2.2 Implement panel serving in `apps/api/src/web/` as in design D1 and D2: two `sirv` instances, `GET`/`HEAD` only, case-insensitive reserved prefixes, cache headers, enabled only when `index.html` exists, with a boot log for both cases; verify with API specs over a fixture directory that cover every scenario of the `panel-hosting` requirements for serving, fallback, reserved paths, missing assets and caching, including the `404` problem body for an unknown API route
- [x] 2.3 Wire the function into `main.ts` before the body parsers, cookie parser and CORS, and rewrite the `trust proxy` comment so that it no longer names nginx; verify a spec that attaches it to a Nest application shows API routes and the webhook raw body still work
- [x] 2.4 Add the precompression script under `apps/panel/scripts/` and run it at the end of the panel `build` script; verify with a unit test of the file selection and size threshold, and that `pnpm exec turbo run build --filter=@abinest/panel...` leaves `.br` and `.gz` files in `dist`
- [x] 2.5 Add API specs for precompressed responses (Brotli, gzip, no `Accept-Encoding`, content type and `Vary`) and verify they pass

## 3. LiveKit signaling proxy and upgrade routing

- [x] 3.1 Implement the HTTP side of the proxy in `apps/api/src/web/` as in design D4: path check, target from `LIVEKIT_URL` including TLS, `ws`/`wss` mapping and base path, header rules, 10 second timeout, `502`, and code-only error logs; verify with specs against a fake upstream covering every HTTP scenario of the proxy requirements in the `voice-calls` delta, including traversal paths, the paths `livekit-client` builds, cookie and `Set-Cookie` removal, forwarded `Authorization`, TLS request options, disabled calls and no token in captured logs
- [x] 3.2 Implement the upgrade side of the proxy; verify with specs that cover frames in both directions, buffered `head` bytes, a relayed non-`101` answer, an unreachable upstream, close from each side, and an established connection that stays open while idle
- [x] 3.3 Add the upgrade router and set `destroyUpgrade: false` on the realtime gateway; verify with specs on a listening server with the real gateway adapter that `/socket.io/` still connects, a signaling upgrade answered after two seconds succeeds, and any other path gets `404` and a closed socket
- [x] 3.4 Verify with a spec on a fully initialized Nest application with the request logger that a proxied request and upgrade produce no log line containing the query string

## 4. Drop `LIVEKIT_PUBLIC_URL`

- [x] 4.1 Remove `url` from `callConnectionSchema`, remove `LIVEKIT_PUBLIC_URL` from the env schema, `LiveKitConfig` and the LiveKit client, and make the panel build the signaling URL from the page origin in `lib/call-media.ts`; drop the `url` assertion from `bruno/calls/start.bru`; update the env, config, LiveKit client, call and call media tests, including `ws` and `wss` pages and a boot with only `LIVEKIT_PUBLIC_URL` set; verify `pnpm typecheck` and `pnpm test` pass
- [x] 4.2 Add the `/livekit` WebSocket proxy to `apps/panel/vite.config.ts`, and update `apps/api/.env.example` and the header of `infra/docker/dev/docker-compose.yml` to three variables; verify that with the dev stack running, `curl -i http://localhost:5173/livekit/rtc/validate` returns LiveKit's answer through the API

## 5. Fixed panel addresses

- [x] 5.1 Replace the runtime configuration with the constants of design D6 and delete `config/runtime-env.ts`, `public/env.js`, its script tag, the related `env.d.ts` types, the test setup stub, `apps/panel/.env.example` and any ESLint block that only served `env.js`; verify panel lint, typecheck, tests and build pass and `dist/index.html` has no `env.js` reference
- [x] 5.2 Remove the panel env copy step and the `VITE_API_BASE_URL` note from `CONTRIBUTING.md` and the root `README.md`, rewrite the Configuration and Docker sections of `apps/panel/README.md`, and describe panel serving in the Docker section of `apps/api/README.md`; update `.claude/rules/panel.md` so that it no longer describes `env.js`, `runtime-env.ts` or the nginx proxy; verify the documented setup commands refer only to files that exist

## 6. Recover from a new panel build

- [x] 6.1 Implement design D7: the `vite:preloadError` listener, the pending navigation record in the router and the served-build comparison, registered in `main.ts` of the panel; verify with unit tests for a changed build with and without a pending navigation, an unchanged build, a failed or non-`200` read, a document without an entry script and concurrent failures
- [x] 6.2 Verify in the production build output that the listener is present and that the entry file name changes after a temporary edit to a lazily loaded view, then revert the edit

## 7. One image, Compose, Swarm and CI

- [x] 7.1 Make `infra/docker/api/Dockerfile` build the `abinest` image as in design D8, remove the `VITE_API_BASE_URL` build setting, and delete `infra/docker/panel/`; check the Turbo docs bundled with the installed package first; verify `docker build -f infra/docker/api/Dockerfile -t abinest .` succeeds and the image contains `/app/public/index.html`
- [x] 7.2 Update the Compose file and its env example: one `api` service with `ABINEST_IMAGE` and `3000:3000`, no `panel` service or panel variables, `CORS_ORIGINS` for port `3000`, three LiveKit variables and corrected comments; verify `docker compose ... config` succeeds with and without `--profile calls` and lists no `panel` service and no published `7880`
- [x] 7.3 Make the same changes in the Swarm stack and its env example, publishing only port `3000`; verify the stack renders with the env example loaded
- [x] 7.4 Update the workflows: one image in `release.yml` and `snapshot.yml` named as in the `app-distribution` spec with a single cache scope, `abinest-snapshot` in `cleanup-snapshots.yml`, no `VITE_API_BASE_URL` in `build.yml`; remove `APP_ENV` from `globalEnv` in `turbo.json`, after checking the Turbo docs bundled with the installed package; verify each file parses as YAML and no workflow refers to a panel image or panel Dockerfile
- [x] 7.5 Update `RELEASING.md` for the single image and Dockerfile, and verify every path it names exists

## 8. Integration verification

- [x] 8.1 Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` and verify they pass
- [x] 8.2 Start the built image with Compose and verify with `curl` and a WebSocket client: `/` returns the panel, `/api/v1` answers, an asset is `immutable` and Brotli encoded, an unknown API route is a `404` problem, an unknown upgrade path is `404`, and the realtime endpoint upgrades; repeat with the `calls` profile and verify `/livekit/rtc/validate` returns LiveKit's answer and `/livekit/twirp/livekit.RoomService/ListRooms` is `404`
- [x] 8.3 Search `apps/*/src`, `apps/panel/public`, `packages`, `infra`, `.github`, `.claude/rules`, `bruno`, the READMEs, `CONTRIBUTING.md` and `RELEASING.md`, and verify there is no remaining `nginx`, `env.js`, `__ENV__`, `LIVEKIT_PUBLIC_URL`, `PANEL_IMAGE`, `API_IMAGE`, `API_PROXY_TARGET` or `VITE_API_BASE_URL`

## 9. Release notes

- [x] 9.1 Add `.changeset/serve-panel-from-api.md` for `@abinest/api`, `@abinest/panel` and `@abinest/contracts` with the breaking changes and the upgrade steps from the design's Migration Plan, noting that an API update can interrupt calls; verify `pnpm exec changeset status` accepts it
- [x] 9.2 Correct the unreleased `.changeset/voice-calls.md`: three LiveKit variables, signaling proxied by the API, and no panel image; verify it does not contradict the new changeset

## 10. Documentation site

- [x] 10.1 In `abinest/docs`, update `index.md`, `guide/what-is-abinest.md`, `guide/architecture.md`, `self-hosting/requirements.md`, `self-hosting/docker-compose.md`, `self-hosting/docker-swarm.md`, `self-hosting/upgrading.md`, `self-hosting/first-admin.md` and `reference/environment-variables.md` for the single image, port `3000`, the upgrade steps and voice calls (three variables, the signaling proxy, media ports, TLS, an external load balancer's idle timeout and the missing TURN/TLS), and copy the Compose, Swarm, env example and `livekit.yaml` files into `public/self-hosting/`; verify the docs build passes and the copies match `infra/docker/`. If the repository is unavailable, list these pages in the pull request description

## 11. Pull request

- [x] 11.1 Commit the remaining work, push the branch, and open a pull request against `main`
