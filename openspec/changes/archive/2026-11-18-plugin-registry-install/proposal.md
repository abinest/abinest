# Proposal

## Why

Plugins are no longer developed inside this monorepo: every plugin lives in its own repository, is released as a `.tgz` archive, and is indexed by `abinest/plugin-registry` in `index.json`. Today the API only runs what someone has already copied into the plugins directory, so getting a plugin onto a running instance means manual file work on the server. An admin should be able to see which plugins exist in the registry and install one at runtime.

The plugins directory also defaults to `../../plugins` resolved from the process working directory. That path leaks the monorepo layout into the runtime, resolves to a root-owned, non-persistent `/plugins` inside the container image, and is not a place the API can write to. Runtime installs need a writable, persistent plugins directory.

## What Changes

- **BREAKING** `GET /api/v1/plugins` returns the union of installed plugins and plugins in the registry. Each item becomes `{ pluginId, install, registry }`: `install` is `{ enabled, running, version }` or null, and `registry` is `{ repository, latestVersion, releases[] }` or null. Each release reports `version`, `prerelease`, `publishedAt`, and a host-computed `compatible`. A top-level `registry.available` reports whether the index could be read. When the registry cannot be reached, the list still returns installed plugins.
- **BREAKING** `PATCH /api/v1/plugins/:pluginId` returns the new item shape.
- New `POST /api/v1/plugins` with `{ pluginId, version? }` (admin only). Without `version`, the API picks the newest compatible non-prerelease release. The API downloads the archive and checksum, verifies the SHA-256, extracts into a staging directory with strict entry checks, checks that the archive manifest matches the index, moves the result into `PLUGINS_DIR/<id>`, upserts the install row as enabled, and launches the plugin. A failed launch keeps the install and reports `running: false`.
- New error codes in `@abinest/contracts`: `PLUGIN_NOT_IN_REGISTRY` (404), `PLUGIN_ALREADY_INSTALLED` (409), `PLUGIN_INCOMPATIBLE` (422), `PLUGIN_DOWNLOAD_FAILED` (502), `PLUGIN_ARCHIVE_INVALID` (502), and `PLUGIN_REGISTRY_UNAVAILABLE` (503).
- New optional env: `PLUGIN_REGISTRY_REPO` (default `abinest/plugin-registry`), `PLUGIN_REGISTRY_TOKEN` (fine-grained PAT; omitted for public repositories), and `PLUGIN_REGISTRY_CACHE_TTL_SECONDS` (default 300; `0` disables the cache). The registry is always on and has no enable flag.
- `PLUGINS_DIR` stays optional. Its default changes from `<cwd>/../../plugins` to `<@abinest/api package root>/data/plugins`. On boot the API creates the directory and fails boot when it is not writable.
- The API image creates `/app/data` owned by the runtime user and declares it a volume. The swarm stack mounts a named volume there. `apps/api/data/` is gitignored.
- The single-replica assumption for runtime installs is documented next to the existing scaling note in the stack file.
- Bruno requests for list and install are added or updated.

### Non-goals

- Upgrading or uninstalling a registry plugin. These need their own change because of rollback, plugin schema, and persona decisions.
- Panel UI for browsing or installing plugins.
- Hot-reload watching of plugins installed at runtime. The dev watcher keeps watching only the plugins it found at boot.
- Multi-replica installs. Each replica only launches what it installed itself.

## Capabilities

### New Capabilities

- `plugin-registry`: reading the plugin registry index (source, token, caching, failure handling), computing release compatibility for this host, and installing a registry release into the plugins directory over `POST /api/v1/plugins`.

### Modified Capabilities

- `plugins`: the admin list response shape and the PATCH response shape change. The plugins directory becomes a host config with a package-root default, a boot-time writability check, and a persistent volume in the image. Directory requirements stop referring to a fixed `/plugins` path.

## Impact

- **Database:** no Prisma schema, migration, or backfill change. Install writes `plugin_installs` rows and persona users through the existing `PluginInstall` model and persona flow, exactly as boot discovery does today.
- **API:** `apps/api/src/plugins/` gets a registry client, an installer, a create endpoint, and a reworked list. Changed files include `apps/api/src/config/env.schema.ts` and `app-config.service.ts`.
- **Contracts:** plugin list, item, and install schemas, plus new `ErrorCode` values in `@abinest/contracts`. This breaks the published package and needs a changeset.
- **Infra:** `infra/docker/api/Dockerfile`, `infra/docker/swarm/stack.yml` and its `.env.example`, `apps/api/.env.example`, and `.gitignore`.
- **Dependencies:** `@abinest/api` adds a direct dependency on `tar` (`^7.5.23`), the same version the CLI already uses. It also adds `@nestjs/cache-manager`, `cache-manager`, and `keyv`, so the registry index is cached through Nest's `CacheModule`. Downloads use Node's global `fetch`.
- **External systems:** GitHub REST API (`api.github.com`), anonymous or with a fine-grained PAT. Anonymous calls are limited to 60 requests per hour, which the index cache absorbs.
- **Bruno:** `bruno/plugins/` list requests and new install requests.
