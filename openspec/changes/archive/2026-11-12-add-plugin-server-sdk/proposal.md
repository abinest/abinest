# Proposal

## Why

The API does not have a host that loads first-party plugins in the same process with a narrow `ctx`. Without a Nest module or a separate process, we need to compile the `/plugins` packages on disk and bring them up at boot, let the admin turn them on and off without a restart, and prove it through a session-bound HTTP gate.

## What Changes

- The `@abinest/plugin-sdk-server` (author + host) and `@abinest/plugin-cli` (`build`) packages are added. There is no separate `plugin-contracts` package.
- Plugins live under `/plugins`, not `packages/`. The `plugins/*` glob is added to the workspace.
- `plugin.json` is only `id` + `version`; the entry is always `dist/index.js`; the default export is `definePlugin` (`start` required, `stop` optional).
- The host loads in the same Node process (no sandbox/RPC). The plugin does not import Nest/Prisma; the only gate is AppCtx / ReqCtx.
- HTTP: at boot a Nest gateway `/api/v1/ext/:pluginId/*`; the plugin writes to a Map with `ctx.routes.register`. On session routes `ReqCtx.auth.user` is the existing `SessionGuard` / `SessionService` identity (`AuthUser`).
- **Database:** Prisma `PluginInstall` → `plugin_installs` (`id`, `pluginId` unique, `enabled` default true, `createdAt`, `updatedAt`). No `runtimeStatus`, version, checksum, User FK. The migration is produced create-only; no backfill.
- Boot scans `/plugins`, upserts valid manifests, and `start`s the `enabled` ones. ADMIN `GET /api/v1/plugins` and `PATCH /api/v1/plugins/:pluginId` `{ enabled }`.
- Proof plugin `/plugins/hello`: session `GET /ping` → `{ userId }`.
- The old plugin packages in the working tree (`packages/plugin-*`), the old `bruno/plugins` endpoints and the leftovers that conflict with them are deleted or replaced according to this thin surface.

Out of scope: a UI SDK, publish/registry, child process, sandbox, KV, path param, public mutation, a panel screen, free (non-prefixed) routes, `provide`.

## Capabilities

### New Capabilities

- `plugins`: The manifest of first-party server plugins, the in-process host, the persistent enable record, admin on/off and the `/ext/<pluginId>` HTTP gate.

### Modified Capabilities

- None. The `auth-session` cookie session does not change; the gateway re-applies the session with the existing `SessionService`.

## Impact

- Prisma: the `plugin_installs` table (the columns above). The delta spec lists each schema field.
- `@abinest/contracts`: plugin list/patch schemas, `PLUGIN_NOT_FOUND`.
- `packages/plugin-sdk-server`, `packages/plugin-cli`, `plugins/hello`.
- `apps/api`: the plugins feature module, the gateway, boot reconcile, Bruno `bruno/plugins`.
- `pnpm-workspace.yaml`: `plugins/*`. No panel UI. design.md shows the host/gateway flow with Mermaid.
