# Tasks

## 1. Contracts

- [x] 1.1 In `packages/contracts/src/plugins/plugin.schema.ts`, replace `pluginInstallItemSchema` / `pluginInstallListSchema` with `pluginInstallStateSchema`, `pluginRegistryReleaseSchema`, `pluginRegistryEntrySchema`, `pluginListItemSchema`, `pluginListSchema` and strict `installPluginSchema` (reusing `PLUGIN_ID_PATTERN` / `PLUGIN_VERSION_PATTERN`), export them from the package index, and verify with contracts unit tests that accept a full item, reject extra keys, and reject `{ pluginId: "Hello" }` and `{ version: "1.0" }`
- [x] 1.2 Add `PLUGIN_NOT_IN_REGISTRY` (404), `PLUGIN_ALREADY_INSTALLED` (409), `PLUGIN_INCOMPATIBLE` (422), `PLUGIN_DOWNLOAD_FAILED` (502), `PLUGIN_ARCHIVE_INVALID` (502), `PLUGIN_REGISTRY_UNAVAILABLE` (503) to `errorCodeSchema` and `DEFAULT_STATUS_BY_CODE`, and verify `defaultStatusForCode` returns those statuses in the contracts error-code test
- [x] 1.3 Add a changeset for `@abinest/contracts` and `@abinest/api` describing the breaking list/PATCH response, the new install endpoint, and the new `PLUGINS_DIR` default, and verify `pnpm changeset status` lists it

## 2. Plugins directory

- [x] 2.1 Extract `findPackageRoot(fromDir, name)` from `findPackageVersion` in `apps/api/src/plugins/host-versions.ts` and verify `test/plugins/host-versions.spec.ts` covers both functions from a nested directory and the not-found error
- [x] 2.2 Change `AppConfigService.pluginsDir` to `resolve(PLUGINS_DIR)` when set, otherwise `<@abinest/api package root>/data/plugins`, and verify in `test/config/app-config.service.spec.ts` that the default is identical for two different `process.cwd()` values and that an explicit value wins
- [x] 2.3 At the start of `PluginsService.onModuleInit`, create the plugins directory recursively, fail with an error naming the directory when it is not writable, and remove `PLUGINS_DIR/.staging`; verify in `test/plugins/plugins.service.spec.ts` that a missing directory is created, a leftover `.staging` folder is removed, and a read-only directory makes init throw
- [x] 2.4 Make `PluginHost.discover()` skip dot-prefixed folders and verify in `test/plugins/plugin-host.test.ts` that a `.staging` folder holding a valid `plugin.json` is not discovered
- [x] 2.5 Add `apps/api/data/` to `.gitignore`, document the new `PLUGINS_DIR` default in `apps/api/.env.example`, and verify `git check-ignore apps/api/data/plugins/x` matches

## 3. Registry config and client

- [x] 3.1 Add `PLUGIN_REGISTRY_REPO` (owner/name pattern, default `abinest/plugin-registry`), optional `PLUGIN_REGISTRY_TOKEN` (empty → unset), and `PLUGIN_REGISTRY_CACHE_TTL_SECONDS` (int ≥ 0, default 300) to `env.schema.ts` with an `AppConfigService.pluginRegistry` getter, document them in `apps/api/.env.example`, and verify `test/config/env.schema.spec.ts` covers the defaults, `not-a-repo`, `-1`, and `0`
- [x] 3.2 Add the API-internal registry index Zod schema in `apps/api/src/plugins/dto/` (`formatVersion` 1, unknown keys passed through) and verify a spec that the README sample parses and `formatVersion: 2` is rejected
- [x] 3.3 Implement `PluginRegistryClient.getIndex({ fresh? })`: contents API with raw accept, bearer only when a token is set, TTL cache, single-flight refresh, stale-if-error, and `PLUGIN_REGISTRY_UNAVAILABLE` when nothing was ever read; inject `fetch` for tests and verify in `test/plugins/plugin-registry.client.spec.ts` the cache hit inside the TTL, a refetch with TTL 0, stale serving on a 500, unavailable with an empty cache, one request for concurrent calls, no `Authorization` without a token, and that the token never appears in logged messages
- [x] 3.4 Implement `PluginRegistryClient.download(url, maxBytes)`: reject a non-`https://api.github.com` origin, `Accept: application/octet-stream`, manual redirect to an `https` `Location` without `Authorization`, abort over the size cap via `content-length` and while reading, `PLUGIN_DOWNLOAD_FAILED` on any failure; verify in the client spec that the redirected request has no `Authorization`, an off-GitHub URL is never fetched, a 404 maps to `PLUGIN_DOWNLOAD_FAILED`, and an oversized body aborts
- [x] 3.5 Register the client in the plugins module and verify the module compiles under `pnpm exec turbo run typecheck --filter=@abinest/api`

## 4. Catalog

- [x] 4.1 Implement the pure `PluginRegistryCatalog` that maps the index plus host versions to entries `{ repository, latestVersion, releases[] }`: semver-descending releases, `compatible` via `isUnversioned` + `checkPluginEngines`, releases with invalid or mismatched manifests marked incompatible and non-installable, and `latestVersion` as the newest compatible non-prerelease; verify in `test/plugins/plugin-registry.catalog.spec.ts` the spec scenarios for a compatible release, an incompatible release, a skipped prerelease, nothing compatible, a missing `engines`, an unversioned host, and a semver order that differs from `publishedAt`
- [x] 4.2 Add release selection (`latest` or explicit version → release, `PLUGIN_NOT_IN_REGISTRY`, or `PLUGIN_INCOMPATIBLE`) and verify catalog spec cases for an explicit prerelease, an explicit incompatible version, an unknown id, an unknown version, and no latest

## 5. Installer

- [x] 5.1 Build test archives in `test/plugins/fixtures` helpers with the `tar` package (valid plugin, `../evil.js`, symlink, hard link, absolute path, missing `plugin.json`, mismatched version) and verify the helper produces them in a temp dir
- [x] 5.2 Implement `PluginInstaller.install(release, pluginsDir)`: download the checksum then the archive, parse the `<64 hex>  <asset name>` line, compare SHA-256, list entries with type and path checks, extract into `.staging/<id>-<random>` with `strict`, no preserved paths or modes, and a file-only filter, validate the staged manifest against the release, then `rename` to `<id>` (`EEXIST`/`ENOTEMPTY` → `PLUGIN_ALREADY_INSTALLED`), removing staging in `finally`; verify in `test/plugins/plugin-installer.spec.ts` the valid install, checksum mismatch, a bad checksum line, each invalid archive fixture → `PLUGIN_ARCHIVE_INVALID` with nothing written outside staging, the manifest mismatch, a pre-existing target, and that no `.staging/*` remains after any failure

## 6. Service, controller, Bruno

- [x] 6.1 Rework `PluginsService.list()` to join `plugin_installs` rows (Prisma Client `findMany`) with catalog entries into `{ registry: { available }, data }` sorted by `pluginId`, catching `PLUGIN_REGISTRY_UNAVAILABLE` into `available: false`; return the same item from `setEnabled` with `registry` null when unavailable; verify in `test/plugins/plugins.service.spec.ts` the not-installed registry plugin, the installed plugin missing from the index, the registry-down list, and PATCH with the registry down
- [x] 6.2 Implement `PluginsService.install(input)`: per-id in-flight set, folder-exists check, select with one fresh retry on not-found, installer, `pluginInstall.upsert` with `create`/`update` `enabled: true` leaving `personaUserId` alone, then `host.find` + `host.launch` with `ensurePersona`; verify in the service spec the latest install → `running` true, launch failure → `running` false with folder and row kept, a concurrent second call → `PLUGIN_ALREADY_INSTALLED`, an earlier disabled row becoming enabled with its persona kept, a fresh-index retry finding a new version, and that an install failure leaves no row
- [x] 6.3 Add `POST /plugins` (`@Roles("ADMIN")`, `createZodDto(installPluginSchema)`, `@HttpCode(201)`) and update the `GET`/`PATCH` return types, keeping logic in the service; verify in `test/plugins/plugins.http.spec.ts` the `201` install, `422` on an invalid body, `403` for `USER`, `401` without a session, and the new list and PATCH shapes
- [x] 6.4 Update `bruno/plugins/list.bru` and `patch.bru` for the new shapes, and add `install.bru`, `install-latest.bru`, `install-conflict.bru`, `install-forbidden.bru`, and `install-unauthorized.bru` using `{{baseUrl}}`/`{{accessToken}}`; verify each file's body matches `installPluginSchema` and the folder lists one file per request

## 7. Infra

- [x] 7.1 In the runner stage of `infra/docker/api/Dockerfile`, create `/app/data/plugins` owned by `nestjs:nodejs` before `USER nestjs` and declare `VOLUME ["/app/data"]`; verify `docker build -f infra/docker/api/Dockerfile .` succeeds and `docker run --rm --entrypoint sh <image> -c 'test -w /app/data/plugins'` exits 0
- [x] 7.2 In `infra/docker/swarm/stack.yml`, mount the named volume `api-data` at `/app/data` on `api`, declare it at the top level, pass through `PLUGIN_REGISTRY_REPO`, `PLUGIN_REGISTRY_TOKEN`, and `PLUGIN_REGISTRY_CACHE_TTL_SECONDS`, and extend the `replicas: 1` comment with the single-replica install assumption; add the variables to `infra/docker/swarm/.env.example`, and verify `docker compose --env-file infra/docker/swarm/.env.example -f infra/docker/swarm/stack.yml config` renders the volume and variables

## 8. Integration checks

- [ ] 8.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/api` and verify it passes, including `test:plugin-host`
- [x] 8.2 Run `openspec validate plugin-registry-install --strict` and verify it passes

## Workflow follow-up

- Do the manual checks in design.md (Manual verification) against a real registry token.
- Archive the change once the changeset exists and review is done.
