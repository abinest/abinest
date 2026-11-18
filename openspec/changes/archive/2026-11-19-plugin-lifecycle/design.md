# Design

## Context

`PluginsService` already owns install rows, personas, registry installs and the admin list; `PluginHost` launches and stops workers; `PluginInstaller` downloads, verifies and unpacks one release into a staging folder and renames it into `PLUGINS_DIR/<id>`. An in-memory `installing` set guards concurrent installs, which is valid because the API runs as a single replica. See `proposal.md` for the motivation and scope.

Facts from the code that shape the design:

- `PluginInstaller.install` is hard-wired to "target must not exist" (`moveIntoPlace` maps `EEXIST` to `PLUGIN_ALREADY_INSTALLED`). The download, checksum, entry-safety and manifest checks are reusable as they are.
- Deleting the persona's messages was considered and rejected: `Message.parent` is `Cascade`, so it would also delete other users' replies under them. The persona, its messages and its files are therefore never deleted by this change.
- Persona email is `<pluginId>@bot.example.com` and unique. After a data-keeping uninstall the user stays, so `ensurePersona` would hit a unique violation on reinstall unless it looks the user up first.
- In development the `PluginFileWatcher` reloads a plugin on `dist/index.js` or `plugin.json` changes through `PluginsService.reload`. A folder swap would trigger it.
- `PluginHost.launch(plugin, { migrate })` already covers engines check, persona hook, schema creation and migrations; `stop` terminates the worker.

## Goals / Non-Goals

**Goals:**
- Update and uninstall are safe on disk: a failure before the swap changes nothing, a failure after it restores the old folder.
- One lock implementation covers install, update, uninstall and PATCH.
- Dropping a plugin's database is a single statement that runs only after the install row is gone, so a failed row delete drops nothing.

**Non-Goals:**
- Reverting database migrations after a failed update.
- Choosing a version, downgrading, or updating several plugins in one call.
- Deleting the persona user, its messages or its files.
- Multi-replica coordination; the in-process lock is enough.
- A "dry run" or trash/undo for purge.

## Decisions

### D1. New routes, not new bodies on existing ones
`POST /plugins/:pluginId/update` (no body) and `DELETE /plugins/:pluginId?purgeData=` sit next to `POST /plugins` and `PATCH /plugins/:pluginId`. Update is not folded into `POST /plugins` with an `update: true` flag because install's contract is "never touch an existing plugin" and its `409` is relied on. `purgeData` is a query parameter because DELETE bodies are dropped by some proxies and by Bruno/axios defaults; the contracts package exports a strict Zod schema for the query that accepts only `"true" | "false"`.

### D2. Update is "verify, then swap, then launch"

```mermaid
sequenceDiagram
    participant A as Admin
    participant S as PluginsService
    participant R as RegistryClient
    participant I as PluginInstaller
    participant H as PluginHost
    participant FS as PLUGINS_DIR

    A->>S: POST /plugins/:id/update
    S->>S: take lock (else PLUGIN_BUSY), check row + source + lstat
    S->>R: getIndex(fresh) -> latestVersion
    S->>S: compare with on-disk version (else PLUGIN_UP_TO_DATE)
    S->>I: stage(release) download + checksum + validate + extract
    I-->>S: staging folder (old version still running)
    S->>H: stop(id)
    S->>FS: rename plugins/id -> .staging/id-old
    S->>FS: rename staging -> plugins/id
    S->>H: launch(plugin, migrate true) if enabled
    alt launch ok or plugin disabled
        S->>FS: rm .staging/id-old
        S-->>A: 200 list item
    else swap or launch failed
        S->>H: stop(id)
        S->>FS: rm plugins/id, rename .staging/id-old -> plugins/id
        S-->>A: 500 PLUGIN_UPDATE_FAILED (running false)
    end
    S->>S: release lock
```

`PluginInstaller` is split into `stage(pluginId, release, pluginsDir)`, which does everything up to and including `assertManifest` and returns the staging path, and `moveIntoPlace`. `install` becomes `stage` + rename (behaviour unchanged); update calls `stage` and does its own two-rename swap. Doing the slow, failure-prone work before `stop` means a bad checksum or archive never interrupts a running plugin.

The "old folder to backup, new folder into place" order is two renames on one filesystem (the staging root is inside `PLUGINS_DIR`), so there is no window in which `PLUGINS_DIR/<id>` is half-written; the only gap is between the renames, during which the plugin is already stopped.

Alternative considered: extract over the existing folder. Rejected; it can leave a mix of two versions, and removed files would linger.

Alternative considered: relaunch the restored version after a failed update. Rejected as the default: a migration may have partly applied, and old code against a newer schema can corrupt data. The plugin stays down until an admin decides (spec: "Failed update restores the previous folder").

### D3. `source` is the safety switch, `lstat` the second guard
Enum `PluginInstallSource { REGISTRY LOCAL }` on `PluginInstall`, default `LOCAL`. Only `PluginsService.install` writes `REGISTRY`; boot discovery inserts `LOCAL`. The default doubles as the backfill, so the migration stays create-only with no data SQL (as the `plugins` spec requires). A registry plugin installed before this change is therefore `LOCAL` and cannot be removed from the panel; an admin removes it by hand once. This is accepted: it errs on the side of not deleting.

`lstat` on the plugin folder catches the case where a developer symlinks a checkout over a `REGISTRY` plugin's folder. Both checks run before anything is stopped or downloaded and fail with `PLUGIN_NOT_MANAGED` (`409`).

Alternative considered: decide by "registry has an entry for this id". Rejected; it turns off deletion whenever GitHub is unreachable and makes behaviour depend on a network call.

### D4. One lock, one meaning of "busy"
The existing `installing` set is renamed (for example `busy`) and wrapped in a small `withPluginLock(pluginId, onBusy, fn)` helper. Install passes `PLUGIN_ALREADY_INSTALLED` as its busy error (unchanged contract); update, uninstall and `setEnabled` pass `PLUGIN_BUSY`. `PluginsService.reload` (the watcher's entry point) returns immediately when the lock is held, which satisfies "File watcher skips a locked plugin" without touching `PluginFileWatcher`. The update launches the plugin itself, so the dropped event loses nothing.

### D5. Uninstall order and the database drop

```mermaid
flowchart TD
    A[DELETE /plugins/:id] --> B{lock free? row exists? REGISTRY and not symlink?}
    B -- no --> X[409 / 404]
    B -- yes --> C[host.stop]
    C --> D[rename plugins/id -> .staging/id-removed]
    D --> F[delete plugin_installs row]
    F -- fails --> R[rename back to plugins/id, error]
    F -- ok --> G[rm .staging/id-removed]
    G --> E{purgeData?}
    E -- no --> H[204]
    E -- yes --> P["DROP SCHEMA IF EXISTS p_id CASCADE"]
    P --> H
```

- The persona user, its messages and its files are never touched, so no `Restrict` relation can block an uninstall and other users' replies are safe. `PluginInstall.personaUserId` points from the install row to the user, so deleting the row is always allowed.
- `DROP SCHEMA` is the one statement Prisma Client cannot express (it has no DDL API). It runs through `$executeRawUnsafe` with the identifier produced by `pluginPostgresSchema(pluginId)`, which already rejects anything outside the schema-name pattern, wrapped in double quotes. It runs last, only after the row is gone. If it fails, the response is an error and the schema is left for the admin; the data-keeping path never runs it.
- The folder is renamed away before the row delete and removed only on success, so a failed row delete puts the plugin back as it was (stopped).

### D6. Persona reuse on reinstall
`ensurePersona` gains a lookup by bot email before creating: when a `BOT` user with that email exists, link it to the row (`personaUserId`) and refresh its name. This is what makes "keep data" real; without it the unique email would make every reinstall after a keep-uninstall fail its persona step and refuse to start.

### D7. Contracts
`PluginInstallState` gains `source: "REGISTRY" | "LOCAL"` (re-exported from the Prisma enum values as a Zod enum, since contracts cannot import the generated client). New query schema `uninstallPluginQuerySchema`. New `ErrorCode` entries with statuses: `PLUGIN_NOT_MANAGED` 409, `PLUGIN_BUSY` 409, `PLUGIN_UP_TO_DATE` 409, `PLUGIN_UPDATE_FAILED` 500. The panel does not need a "removable" flag: it can derive managed-ness from `install.source`; the symlink case is a server-side refusal.

## Risks / Trade-offs

- [Dropping the schema is irreversible] → The API requires an explicit `purgeData=true`; the panel change adds a typed-name confirmation.
- [A failed update after a partly applied migration leaves new schema + old code] → The old version is not restarted automatically, the error is surfaced, and the log names the migration step. Rollback of migrations is out of scope.
- [Crash between the two renames of the swap] → The backup lives in `.staging`, which boot already clears (`preparePluginsDir`), so a crash after the first rename would lose the old folder on next boot and leave no plugin folder. Mitigation: the swap records nothing on disk, but the row still exists and the admin can reinstall from the registry; boot cleanup is changed to restore a `*-old` backup whose target folder is missing before deleting staging. Covered by a task.
- [Pre-existing registry installs are `LOCAL`] → Accepted (D3); documented in the docs task.
- [`DROP SCHEMA` via raw SQL] → Identifier is built only from the validated schema helper and double-quoted; no user input reaches the statement.
- [Single-replica lock] → Same assumption as install today; stated in the specs.

## Migration Plan

1. Deploy the Prisma migration (`prisma migrate deploy`): adds the enum and the column with default `LOCAL`; all current rows become `LOCAL`.
2. Roll forward only. If the release is reverted, the extra column is ignored by older code (it is non-null with a default).
3. No data backfill or manual step; admins who want to manage an older registry install from the panel reinstall it once.

## Open Questions

- Whether `plugin_installs` rows created by a future "adopt local plugin" action should flip `source` to `REGISTRY`. Not needed now; the install path already sets it.
