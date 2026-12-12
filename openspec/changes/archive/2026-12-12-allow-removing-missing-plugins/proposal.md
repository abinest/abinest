# Proposal

## Why

Boot discovery writes a `plugin_installs` row with `source` `LOCAL` for every plugin folder it finds, and that row
outlives the folder. When a developer points `PLUGINS_DIR` at a local checkout and later switches it back, the row
stays `LOCAL` with no folder behind it: the panel offers no action for a `LOCAL` plugin and the API refuses to
uninstall it with `PLUGIN_NOT_MANAGED`, so the only way out is deleting the row by hand in the database.

## What Changes

- The admin plugin list reports whether a plugin's folder exists: `install` gains a required `present` boolean.
- Uninstall accepts a plugin whose folder is missing, whatever its `source`. With the folder present, the existing
  managed check (`REGISTRY` and not a symbolic link) is unchanged. `purgeData` keeps working as today.
- The panel shows a new Missing state for an installed plugin whose folder is missing, ahead of the Local and
  registry states. It offers Uninstall, and Install when the registry has a compatible release; it offers no
  Enable, Disable or Update. A registry install whose folder is gone moves from Failed to start to Missing.
- No database schema or data change. The row, the persona user and the plugin's Postgres schema are handled exactly
  as the existing uninstall handles them.

Out of scope: a `REGISTRY` row whose folder now resolves to a developer's real checkout can still be updated or
uninstalled, because the managed check trusts the stored `source`. That is tracked separately.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: the admin list item gains `install.present`; the managed-plugin check no longer refuses an uninstall
  when the plugin folder is missing.
- `plugin-marketplace`: the state derivation gains a Missing state with its own actions and notice, and its texts
  are localized.

## Impact

- Contracts: `pluginInstallStateSchema` in `packages/contracts/src/plugins/plugin.schema.ts` gains `present`.
  Clients that parse the list with the strict schema must use the new contracts version.
- API: `PluginsService.installState` and `requireManaged` in `apps/api/src/plugins/plugins.service.ts`; tests in
  `apps/api/test/plugins/`.
- Panel: `apps/panel/src/lib/plugin-state.ts`, whose state and notice maps the plugin list row and the plugin
  detail page share, the `en` and `tr` locales, and `apps/panel/test/lib/plugin-state.spec.ts`.
- Bruno: the list response example, if the collection carries one.
- Docs: the plugin admin API page in `abinest/docs` (list response shape and uninstall rule).
