# Design

## Context

See proposal.md - Why. Today three places decide what an admin can do with an installed plugin:

- `PluginsService.onModuleInit` upserts a `LOCAL` row for each discovered folder and never touches a row whose folder
  is gone.
- `PluginsService.requireManaged` refuses any row whose `source` is not `REGISTRY`, before it looks at the folder.
  `uninstallLocked` already copes with a missing folder (`moved` is false, so it only stops the worker, deletes the
  row and optionally drops the schema).
- `derivePluginState` in the panel returns Local, with no Uninstall and no Install, for any `LOCAL` row.

The backend install path already accepts a plugin whose folder is missing and flips its row to `REGISTRY`, so the only
backend gap is uninstall.

## Goals / Non-Goals

**Goals:**
- An admin can clear a row whose folder is gone, or reinstall it from the registry, without touching the database.
- A plugin whose folder exists keeps exactly today's rules.

**Non-Goals:**
- Removing rows automatically on boot.
- Deciding "managed" from the folder instead of the stored `source` (the reverse-direction risk in the proposal).
- Changing the Uninstall dialog.

## Decisions

### An explicit `present` flag in the list item
`install.version` is already null when the folder is missing, but it is also null when the folder exists and its
manifest is unreadable. If the panel keyed Missing on `version === null`, it would offer Uninstall for a `LOCAL`
plugin with a broken manifest, and the API would answer `PLUGIN_NOT_MANAGED`. A separate `present` boolean computed
with the same `lstat` the uninstall check uses keeps the panel and the API in agreement.

`present` uses `lstat`, not `stat`, so a symbolic link counts as present even when its target is gone. That matches
`requireManaged`, which refuses symbolic links: a dangling link is still a developer's link, and the panel must not
offer an Uninstall the API will refuse.

### Reuse the uninstall endpoint
A missing folder only relaxes the `source` check in `requireManaged`, and only for uninstall (`folderRequired`
false). Update still needs a managed row and a folder, so its responses do not change. No new endpoint, error code,
Bruno request or panel API call is needed, and `purgeData` behaves as it does for any uninstall.

```mermaid
flowchart TD
    A[DELETE /plugins/:id] --> B{row exists?}
    B -- no --> E404[404 PLUGIN_NOT_FOUND]
    B -- yes --> C[lstat PLUGINS_DIR/id]
    C --> D{entry exists?}
    D -- no --> U[uninstallLocked: stop worker, delete row, purgeData drops schema]
    D -- yes --> F{source REGISTRY and not a symlink?}
    F -- no --> E409[409 PLUGIN_NOT_MANAGED]
    F -- yes --> U
```

Alternative considered: a separate "forget" endpoint that only deletes the row. Rejected because it duplicates
uninstall's lock, worker stop and purge handling for no behavioural difference.

### Missing ranks above Local in the panel
The derivation checks `present` before `source`, so a missing `LOCAL` plugin and a missing `REGISTRY` plugin show
the same state and the same actions. A registry plugin whose folder was deleted therefore shows Missing instead of
Failed to start, which names the actual cause. Missing entries go to the attention group, like Failed to start,
because they need an admin decision.

Install is offered for Missing under the same rule as Available: the registry is reachable and has a compatible
`latestVersion`. The panel already sends Install without a version, and the API already upserts the row to
`REGISTRY`.

### Uninstall dialog is reused unchanged
The dialog says the plugin's files will be removed, which is already true for a missing folder. Its database option
is still useful: a developer may want the plugin's schema gone too. The row's own notice explains that the folder is
missing, so no dialog variant is added.

### Boot pruning rejected
Deleting rows with a missing folder at boot would remove the need to click, but it would drop a `disabled` choice
silently, and a temporarily unmounted plugins volume would remove every `LOCAL` row on the next start.

## Risks / Trade-offs

- [The strict `pluginInstallStateSchema` gains a required field] → API, panel and contracts ship together from this
  monorepo; the change gets a changeset for the three packages.
- [`present` adds an `lstat` per installed plugin to every list call] → The list already reads each manifest from
  disk; one more `lstat` per row is negligible next to the registry read.
- [A REGISTRY row whose folder exists but points at a developer checkout is still treated as managed] → Out of
  scope; tracked as a separate issue.

## Manual verification

- With `PLUGINS_DIR` pointing at the repository `plugins/` folder, start the API, then unset `PLUGINS_DIR` and restart:
  `hello` shows Missing with Uninstall, and Install if the registry lists it.
- Uninstall the missing `hello` without the database option: it leaves the list, and `p_hello` still exists.
- Point `PLUGINS_DIR` back at `plugins/`: `hello` is rediscovered as Local and its persona is relinked.
- A registry plugin whose folder was deleted by hand shows Missing, not Failed to start.
- Both locales show the Missing state name and notice.
