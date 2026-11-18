# Design

## Context

See proposal.md (Why) for the motivation. The current state that shapes this design:

- `PluginsService.onModuleInit` runs `PluginHost.discover()` over `config.pluginsDir`, upserts `PluginInstall`, and calls `PluginHost.launch()` with a `beforeStart` that sets up the persona. `PluginHost.find(id)` loads one folder, and `launch()` never throws: it runs the engines check, `beforeStart`, the entry check, schema creation, and the worker start. Runtime install can reuse `find` and `launch` unchanged.
- `PluginHost` keeps the host's core and SDK versions (`PLUGIN_HOST_VERSIONS`) and checks engines with `checkPluginEngines` / `isUnversioned` from `@abinest/contracts/plugin-engines`. The registry's compatibility check must use the same functions, so "compatible" in the list and "launchable" can never disagree.
- `host-versions.ts` already walks up from `__dirname` to the `@abinest/api` `package.json`. That walk works from `src/`, `dist/src/`, and `/app/dist/src/`, and the package root comes from the same walk.
- `AppConfigService.pluginsDir` defaults to `resolve(process.cwd(), "../../plugins")`.
- The image's runner stage copies the `pnpm deploy` output to `/app` and runs as `nestjs:nodejs`. The swarm stack runs `api` with `replicas: 1` and no volumes.
- `tar` (v7) is a dependency of the CLI; the API adds the same version. Node 22 provides global `fetch`.
- The registry index is described in `abinest/plugin-registry/README.md`. It is append-only, so an entry can point at a deleted release, and every asset `url` is a GitHub REST asset URL that needs `Accept: application/octet-stream` and answers with a redirect to a signed download host.

## Goals / Non-Goals

**Goals:**
- One code path for "compatible" shared by the list, install selection, and launch.
- A failed install never leaves a partial `PLUGINS_DIR/<id>`.
- The registry being slow, down, or rate-limited never breaks managing already-installed plugins.
- The token never leaves `api.github.com`.

**Non-Goals:**
- No retry or backoff on GitHub calls. The admin retries the request.
- No signature verification beyond the SHA-256 published next to the archive. The checksum proves integrity, not origin. Trust comes from the configured registry repository and the token's scope.
- No streaming progress for long downloads. Install is one synchronous request.

## Decisions

### Components

Three new units live under `apps/api/src/plugins/`, plus changes to existing ones:

- `PluginRegistryClient`: fetches, validates, and caches `index.json`. It is the only place that knows GitHub URLs and the token, and it also performs asset downloads so the auth rules stay in one place.
- `PluginRegistryCatalog`: turns the raw index into catalog entries (`repository`, `latestVersion`, `releases[]` with `compatible`) using the host versions. It is pure, which makes it easy to unit test.
- `PluginInstaller`: performs download → verify → stage → validate → rename. It knows nothing about Prisma or launching.
- `PluginsService` gains `install()` and builds list and PATCH items by joining install rows with the catalog. It owns the per-id in-flight lock, the row upsert, and the launch, reusing the existing `ensurePersona`.

A separate `PluginRegistryModule` was considered. It was rejected because the feature has no consumer outside `plugins/`, and the existing module already owns `PluginHost` and the service the installer hands off to.

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant C as PluginsController
    participant S as PluginsService
    participant R as PluginRegistryClient
    participant K as PluginRegistryCatalog
    participant I as PluginInstaller
    participant GH as api.github.com
    participant FS as PLUGINS_DIR
    participant H as PluginHost
    participant DB as Prisma (plugin_installs)

    Admin->>C: POST /plugins { pluginId, version? }
    C->>S: install(input)
    S->>S: acquire in-flight lock for pluginId (409 if held)
    S->>FS: PLUGINS_DIR/<id> exists?
    alt exists
        S-->>C: 409 PLUGIN_ALREADY_INSTALLED
    end
    S->>R: getIndex()
    R->>GH: GET /repos/{repo}/contents/index.json (if cache expired)
    GH-->>R: index.json
    S->>K: select(index, pluginId, version, hostVersions)
    alt not found in cached index
        S->>R: getIndex({ fresh: true })
        S->>K: select(...) again
    end
    K-->>S: release (or 404 / 422)
    S->>I: install(release)
    I->>R: download(checksum.url), download(archive.url)
    R->>GH: GET asset (Accept octet-stream, redirect manual)
    GH-->>R: 302 Location: signed host
    R->>R: GET Location without Authorization
    I->>I: sha256 == checksum digest
    I->>FS: list entries, extract to .staging/<id>-<rand>
    I->>I: staged plugin.json == release id and version
    I->>FS: rename .staging/<id>-<rand> -> <id>
    I-->>S: done (or 502 after removing staging)
    S->>DB: upsert pluginId (enabled: true)
    S->>H: find(id) then launch(plugin, beforeStart: ensurePersona)
    H-->>S: running true/false
    S->>S: release lock
    S-->>C: 201 item { pluginId, install, registry }
```

### Registry index fetch

`GET https://api.github.com/repos/{PLUGIN_REGISTRY_REPO}/contents/index.json` with `Accept: application/vnd.github.raw+json` and `X-GitHub-Api-Version`, plus `Authorization: Bearer` only when a token is set. One endpoint works for both private repositories (with the token) and public ones (anonymous), so the move to public repositories is a config change only.

`raw.githubusercontent.com` was rejected: private repositories there need different token handling, and the CDN caches for minutes in ways we cannot control.

The body is parsed with a Zod schema in `apps/api/src/plugins/dto/` that accepts `formatVersion: 1` and passes unknown keys through. This schema is API-internal and does not go to contracts, because the panel never sees the raw index. Each release manifest is then parsed with the contracts `pluginManifestSchema`. A release that fails that parse, or whose id or version disagrees with its index key or `version`, becomes a catalog release with `compatible: false` and is marked non-installable instead of being dropped, so the admin can see why a release cannot be used.

### Cache

The index is cached through Nest's `CacheModule` (`@nestjs/cache-manager`, in-memory store registered in `PluginsModule`), so a shared store such as Redis can replace it later without touching the client. Two keys, both namespaced by the registry repository, are written only after a successful parse:

- `plugin-registry:<repo>:index` with the configured TTL in milliseconds. It is skipped when the TTL is `0`.
- `plugin-registry:<repo>:last-good` with no expiry, replaced on every successful fetch.

`getIndex()` returns the `index` entry while it exists. Otherwise it fetches, and when the fetch fails it returns `last-good` if there is one (stale-if-error), or throws `PLUGIN_REGISTRY_UNAVAILABLE`. A separate never-expiring key is needed because the cache store deletes an entry when its TTL passes, which would otherwise lose the stale copy. Concurrent refreshes share one in-flight promise so a burst of list calls makes one GitHub request. `getIndex({ fresh: true })` skips the TTL but still falls back to the stale cache. Install uses it only for the single retry when a requested id or version is missing.

The list catches `PLUGIN_REGISTRY_UNAVAILABLE` and renders `registry.available: false` with every `registry` field null. PATCH does the same silently.

### Compatibility and latest version

The catalog calls `isUnversioned(hostVersions.core)` and `checkPluginEngines(manifest.engines, hostVersions)`, the same pair `PluginHost.enginesSatisfied` uses. Releases are sorted by version, newest first, because the index is sorted by `publishedAt`, which can disagree with semver after a backport. A valid manifest version is always `major.minor.patch` (`PLUGIN_VERSION_PATTERN`), so a numeric comparison of the three parts is exact and the API needs no `semver` dependency. Versions outside that pattern can only belong to incompatible releases and sort last. `latestVersion` is the first release that is compatible and not prerelease.

The list sends `releases` in full. The index is small (one entry per release with no assets in the response), and the panel needs the list to offer a version picker later.

### Asset download and token scope

`download(url)` refuses any URL whose origin is not `https://api.github.com`, which protects against a tampered index exfiltrating the token. It sends `Accept: application/octet-stream` with `redirect: "manual"`. On a `3xx` it reads `Location`, requires `https:`, and fetches it with no `Authorization` header. Following the redirect by hand, instead of trusting `fetch` to strip credentials on a cross-origin redirect, makes the guarantee explicit and testable.

The response body is read into memory up to 100 MiB, and a larger `content-length` or body aborts with `PLUGIN_DOWNLOAD_FAILED`. Plugin archives are small, a buffer makes the SHA-256 and the entry listing simple, and 100 MiB fits in the 512 MB container limit. The limit is a module constant, not env. It can become config if a real plugin needs more.

The checksum is downloaded first because it is tiny and fails fast on a deleted release.

### Extraction

Extraction uses the `tar` package in two passes over the verified buffer:

1. **List** (`tar.t`) with an `onentry` check: `type` must be `File`, with `Directory` skipped. The path must be relative, have no `..` segment, and match `path.posix.normalize`. Any other type (`SymbolicLink`, `Link`, devices) or a bad path fails with `PLUGIN_ARCHIVE_INVALID`. The pass also records whether `plugin.json` exists at the root.
2. **Extract** (`tar.x`) into the staging directory with `strict: true`, `preservePaths: false`, `noChmod: true`, and a `filter` that admits only `File` entries. Mode and owner are not preserved, so files are owned by the API user.

The staged `plugin.json` is then parsed with `pluginManifestSchema`, and its `id` and `version` must equal the selected release. Validating the archive is defense in depth: `abinest pack` already guarantees this layout, but the API must not trust a download.

### Staging and atomic rename

Staging lives at `PLUGINS_DIR/.staging/<id>-<random>`. Being inside `PLUGINS_DIR` keeps it on the same filesystem, which makes `rename` atomic on the volume. Discovery never treats it as a plugin, because the `.staging` folder has no `plugin.json`; discovery also skips dot-folders explicitly to make that intent obvious. The final step is `rename(staging, PLUGINS_DIR/<id>)`. If the target appeared in the meantime, `rename` fails with `ENOTEMPTY` or `EEXIST` and the result is `PLUGIN_ALREADY_INSTALLED`. Every failure path removes the staging folder in `finally`. Boot removes `PLUGINS_DIR/.staging` before discovery.

`os.tmpdir()` was rejected for staging because it is usually another filesystem in a container, and `rename` across devices fails with `EXDEV`.

### Concurrency

`PluginsService` holds a `Set<string>` of ids being installed. The existence check, the lock, and the rename together cover concurrent requests in one process. Across replicas the stack runs `replicas: 1`, and the stack file says so (see Risks).

### Install row and launch

```ts
prisma.pluginInstall.upsert({
  where: { pluginId },
  create: { pluginId, enabled: true },
  update: { enabled: true },
});
```

`update` sets `enabled: true` because an explicit install is the admin asking for the plugin to run. An earlier disabled row whose folder disappeared would otherwise come back disabled. `personaUserId` is not touched, so an existing persona is reused. Then `host.find(id)` and `host.launch(plugin, { beforeStart: () => ensurePersona(...) })` run, which is exactly the enable path. `migrate` defaults to true for storage plugins. A `false` launch result is returned as `install.running: false` with `201`.

### Plugins directory default

`findPackageRoot(fromDir, "@abinest/api")` is extracted from `findPackageVersion` in `host-versions.ts`, and both functions share the walk. `AppConfigService.pluginsDir` returns `resolve(PLUGINS_DIR)` when set, otherwise `join(findPackageRoot(__dirname, "@abinest/api"), "data", "plugins")`. The result is `apps/api/data/plugins` in the workspace and `/app/data/plugins` in the image.

Alternatives considered: making `PLUGINS_DIR` required, which the user rejected in favor of a default; an XDG or home path, which is wrong for a container service; and an environment-specific default, which means two behaviors and an unclear test default. The `data/` parent follows the Grafana model and leaves room for a future `DATA_DIR`.

A new `PluginsDirectory` step runs at the start of `PluginsService.onModuleInit`: `mkdir(dir, { recursive: true })`, `access(dir, W_OK)`, and removal of `.staging`. It throws on failure, which fails Nest bootstrap and so the boot.

### Contracts

In `packages/contracts/src/plugins/plugin.schema.ts`:

- `pluginInstallStateSchema` = `{ enabled, running, version }`
- `pluginRegistryReleaseSchema` = `{ version, prerelease, publishedAt, compatible }`
- `pluginRegistryEntrySchema` = `{ repository, latestVersion, releases }`
- `pluginListItemSchema` = `{ pluginId, install, registry }`
- `pluginListSchema` = `{ registry: { available }, data }`
- `installPluginSchema` = strict `{ pluginId, version? }`, which reuses `PLUGIN_ID_PATTERN` and `PLUGIN_VERSION_PATTERN`

The old `pluginInstallItemSchema` and `pluginInstallListSchema` are removed. Nothing in the panel or Bruno imports them today. Six new `ErrorCode` values are added with their default statuses. A changeset bumps `@abinest/contracts` and `@abinest/api` (`fixed` group), described as breaking.

### Env

Defined in `env.schema.ts` and exposed through a single `AppConfigService.pluginRegistry` getter:

- `PLUGIN_REGISTRY_REPO`: `z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/)`, default `abinest/plugin-registry`
- `PLUGIN_REGISTRY_TOKEN`: optional, empty treated as unset
- `PLUGIN_REGISTRY_CACHE_TTL_SECONDS`: `z.coerce.number().int().min(0)`, default `300`

### Infra

Dockerfile runner stage, before `USER nestjs`:

```dockerfile
RUN mkdir -p /app/data/plugins && chown -R nestjs:nodejs /app/data
VOLUME ["/app/data"]
```

A new named volume is empty on first mount, so Docker copies the image's `/app/data` into it, ownership included. `stack.yml` gets `volumes: [api-data:/app/data]` on `api`, a top-level `api-data` volume, and the registry variables as `${...:-}` passthroughs. The comment next to `replicas: 1` gains a note that runtime plugin installs assume a single replica. `apps/api/data/` goes into `.gitignore`. `apps/api/.env.example` documents the new default and the three registry variables.

## Risks / Trade-offs

- **Multi-replica:** Each replica writes to its own volume and launches only its own installs, and a shared volume would race. → Documented next to `replicas: 1`. Fan-out (DB-backed desired state plus reconcile on each replica) is a future change.
- **Running untrusted code:** An installed plugin runs in a worker thread inside the API process, which is not a sandbox. → Only `ADMIN` can install, only from the configured registry repository, and the asset origin and checksum are checked. The README and env docs state that the token scopes which repositories can be installed.
- **Append-only index lists deleted releases:** → The checksum download fails with `PLUGIN_DOWNLOAD_FAILED` before any file is written.
- **Anonymous rate limit (60/h):** → The TTL cache, single-flight refresh, and stale-if-error mean a busy admin page makes at most one call per TTL.
- **Large archives held in memory:** → The 100 MiB cap is checked against `content-length` and while reading.
- **Behavior change for anyone relying on the old default:** A deployment that never set `PLUGINS_DIR` now looks in `<package root>/data/plugins` instead of `../../plugins`. → No first-party plugins exist and the image had no plugins under `/plugins`. The changeset calls this out.
- **Newly installed plugins are not hot-reloaded in dev:** The watcher's path set is fixed at bootstrap. → Accepted as a non-goal. Restarting the API picks them up.

## Migration Plan

1. Ship the contracts change, API, and image together (fixed versioning).
2. Deployments that set `PLUGINS_DIR` keep it. Deployments that did not now get `/app/data/plugins`; on swarm, the new `api-data` volume is created on the first deploy.
3. For private registry repositories, set `PLUGIN_REGISTRY_TOKEN` to a fine-grained PAT with read access to `abinest/plugin-registry` and every plugin repository. Remove it once those are public.
4. Rollback: redeploy the previous image. Installed plugin folders stay on the volume. The old image's default path does not see them, which only means they do not start, and no data is lost.

## Manual verification

- With a token set, `GET /api/v1/plugins` on a fresh instance lists `hello-plugin` with `install: null` and `latestVersion` set.
- `POST /api/v1/plugins { "pluginId": "hello-plugin" }` returns `201` with `running: true`, `GET /api/v1/ext/hello-plugin/ping` answers, and the folder exists under the plugins directory.
- After redeploying the swarm stack, the plugin is still listed as installed and running.
