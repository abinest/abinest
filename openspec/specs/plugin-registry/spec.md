# plugin-registry Specification

## Purpose

Lets an admin discover the plugin releases published in the abinest plugin registry and install one into the running API, so plugins reach an instance without manual file work on the server.

## Requirements

### Requirement: Registry source is host config
The API MUST read the registry from the `index.json` file at the default branch root of the GitHub repository named by the `plugins.registryRepo` system setting, which defaults to `abinest/plugin-registry`. The value MUST be `<owner>/<name>`, otherwise the settings write MUST be rejected with `422` and `VALIDATION_FAILED`. A changed value MUST apply to the next registry read without a restart. The registry has no enable flag and is always available to admins.

#### Scenario: Default repository
- **WHEN** no `plugins` setting is stored
- **THEN** the registry index is read from `abinest/plugin-registry`

#### Scenario: Invalid repository rejected
- **WHEN** an admin sets `plugins.registryRepo` to `not-a-repo`
- **THEN** the write is rejected with `422` and `VALIDATION_FAILED` and the previous repository stays in use

#### Scenario: Repository changed at runtime
- **WHEN** an admin changes `plugins.registryRepo` to `acme/registry` and lists plugins
- **THEN** the index is read from `acme/registry` without a restart

### Requirement: Registry token is optional
The API MUST accept an optional `plugins.registryToken` secret setting. When it is readable, the API MUST send it as a bearer token on every registry request to `https://api.github.com`, and on no other host. When it is unset or unreadable, the API MUST send registry requests without credentials. The token MUST NOT appear in logs, error details, or responses.

#### Scenario: Token sent to GitHub
- **WHEN** `plugins.registryToken` is set and the API reads the index
- **THEN** the request to `api.github.com` carries `Authorization: Bearer <token>`

#### Scenario: Anonymous registry
- **WHEN** `plugins.registryToken` is unset and the index repository is public
- **THEN** the index is read without an `Authorization` header

#### Scenario: Unreadable token
- **WHEN** `plugins.registryToken` was stored under a different encryption key
- **THEN** the index is read without an `Authorization` header

#### Scenario: Token not forwarded off GitHub
- **WHEN** an asset download is redirected from `api.github.com` to another host
- **THEN** the request to the other host carries no `Authorization` header

### Requirement: Registry index is cached
The API MUST cache the parsed index for `plugins.registryCacheTtlSeconds` seconds, a non-negative integer setting that defaults to 300. `0` MUST disable the cache. A negative or non-integer value MUST be rejected on write with `422` and `VALIDATION_FAILED`. Changing the repository or the token MUST make the next read fetch the index again. Archive and checksum downloads MUST NOT be cached.

#### Scenario: Cached within TTL
- **WHEN** the TTL is 300 and the admin lists plugins twice within 300 seconds
- **THEN** the index is fetched from GitHub once

#### Scenario: Cache disabled
- **WHEN** the TTL is 0 and the admin lists plugins twice
- **THEN** the index is fetched from GitHub twice

#### Scenario: Invalid TTL rejected
- **WHEN** an admin sets `plugins.registryCacheTtlSeconds` to `-1`
- **THEN** the write is rejected with `422` and `VALIDATION_FAILED`

#### Scenario: Repository change bypasses the cache
- **WHEN** the index is cached and an admin changes `plugins.registryRepo`
- **THEN** the next list fetches the index from the new repository

### Requirement: Stale index is served when GitHub fails
When refreshing an expired index fails because of a network error, a non-success status, or a body that is not a valid index, the API MUST keep using the last successfully parsed index, if one exists, and MUST log the failure without the token. The registry counts as unavailable only when no index was ever read successfully.

#### Scenario: GitHub down after a good read
- **WHEN** the index was read successfully, the TTL has passed, and GitHub now answers 500
- **THEN** the list uses the earlier index and reports `registry.available` true

#### Scenario: GitHub down with nothing cached
- **WHEN** no index was ever read and GitHub answers 500
- **THEN** the list reports `registry.available` false

### Requirement: Registry index format
The API MUST accept only an index whose `formatVersion` is `1` and that has a `plugins` object. Unknown fields MUST be ignored. A release whose `manifest` does not satisfy the host's `plugin.json` rules, or whose manifest `id` or `version` differs from its index key or `version`, MUST be listed with `compatible` false and MUST NOT be installable.

#### Scenario: Unknown format version
- **WHEN** the index has `formatVersion` 2
- **THEN** the index is treated as invalid and is not used

#### Scenario: Release without engines
- **WHEN** a release manifest has no `engines`
- **THEN** that release is listed with `compatible` false

### Requirement: Release compatibility is computed by the host
A release MUST be `compatible` exactly when the host launch check would accept the engines range of its manifest against the host's abinest version, by the same engines range lower-bound rule and minimum supported version. The range is `engines.abinest`, or `engines.core` in the deprecated form. The registry's own data MUST NOT decide compatibility.

#### Scenario: Compatible release
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Compatible release with the deprecated keys
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Deprecated SDK range does not affect compatibility
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Incompatible release
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines.abinest` `">=99.0.0"`
- **THEN** that release is listed with `compatible` false

#### Scenario: Release below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` false

#### Scenario: Release with both forms
- **WHEN** a release declares `engines` `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** that release is listed with `compatible` false

#### Scenario: Host reporting 0.0.0 has no exception
- **WHEN** the host's abinest version is `0.0.0` and a release declares `engines` `{ "abinest": "^0.2.0" }`
- **THEN** that release is listed with `compatible` false

### Requirement: Latest version is the newest compatible release
For each registry plugin, `latestVersion` MUST be the highest version by semver among its releases that are compatible and not prerelease, or null when there is none. Releases MUST be listed newest first by semver.

#### Scenario: Prerelease is skipped
- **WHEN** a plugin has compatible releases `0.2.0` (prerelease) and `0.1.0`
- **THEN** `latestVersion` is `0.1.0` and `releases` lists `0.2.0` then `0.1.0`

#### Scenario: Nothing compatible
- **WHEN** every release of a plugin is incompatible
- **THEN** `latestVersion` is null

### Requirement: Admin installs a registry plugin
An authenticated `ADMIN` MUST install through `POST /api/v1/plugins` with a strict body `{ pluginId, version? }`. `pluginId` MUST satisfy the manifest id rules, and `version` MUST be `major.minor.patch`. On success the response MUST be `201` with the list item of that plugin. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Install latest
- **WHEN** an admin POSTs `{ "pluginId": "hello-plugin" }` and `latestVersion` is `0.1.0`
- **THEN** the response is `201` and the item's `install.version` is `0.1.0`

#### Scenario: Invalid body
- **WHEN** an admin POSTs `{ "pluginId": "Hello", "extra": 1 }`
- **THEN** the response is `422` and `VALIDATION_FAILED` and nothing is downloaded

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` POSTs to `/api/v1/plugins`
- **THEN** the response is `403` and `AUTH_INSUFFICIENT_ROLE`

### Requirement: Install selects a release
Without `version`, the install MUST use `latestVersion`, and MUST respond `422` with `PLUGIN_INCOMPATIBLE` when it is null. With `version`, it MUST use that release even when it is a prerelease, and MUST respond `422` with `PLUGIN_INCOMPATIBLE` when that release is not compatible. An unknown `pluginId` or `version` MUST respond `404` with `PLUGIN_NOT_IN_REGISTRY`.

#### Scenario: Explicit prerelease
- **WHEN** an admin installs `hello-plugin` with `version` `0.2.0`, which is a compatible prerelease
- **THEN** `0.2.0` is installed

#### Scenario: Explicit incompatible version
- **WHEN** an admin installs a release that is listed with `compatible` false
- **THEN** the response is `422` and `PLUGIN_INCOMPATIBLE` and nothing is downloaded

#### Scenario: Unknown version
- **WHEN** an admin installs `hello-plugin` with `version` `9.9.9`, which is not in the index
- **THEN** the response is `404` and `PLUGIN_NOT_IN_REGISTRY`

### Requirement: Install refreshes the index once for an unknown release
When the requested `pluginId` or `version` is missing from a cached index, the install MUST fetch the index from GitHub once more before answering `PLUGIN_NOT_IN_REGISTRY`. When no index can be read, the install MUST respond `503` with `PLUGIN_REGISTRY_UNAVAILABLE`.

#### Scenario: Newly published release
- **WHEN** the cached index lacks `hello-plugin` `0.3.0` and GitHub's current index has it
- **THEN** the install uses the fresh index and installs `0.3.0`

#### Scenario: Registry unreachable
- **WHEN** no index was ever read and GitHub cannot be reached
- **THEN** the install responds `503` and `PLUGIN_REGISTRY_UNAVAILABLE`

### Requirement: Install refuses an existing plugin
When `PLUGINS_DIR/<pluginId>` already exists, or another install of the same `pluginId` is in progress in this process, the install MUST respond `409` with `PLUGIN_ALREADY_INSTALLED`, MUST NOT download anything, and MUST NOT change any file or row.

#### Scenario: Folder exists
- **WHEN** `PLUGINS_DIR/hello-plugin` exists and an admin installs `hello-plugin`
- **THEN** the response is `409` and `PLUGIN_ALREADY_INSTALLED` and the folder is unchanged

#### Scenario: Concurrent install
- **WHEN** two installs of `hello-plugin` arrive at the same time
- **THEN** one proceeds and the other responds `409` and `PLUGIN_ALREADY_INSTALLED`

### Requirement: Install verifies the archive checksum
The install MUST download the release `archive` and `checksum` assets, which MUST be `https://api.github.com` URLs. The checksum file MUST hold one line with a 64-character hex digest, two spaces, and the archive asset name. The archive's SHA-256 MUST equal that digest. A download failure MUST respond `502` with `PLUGIN_DOWNLOAD_FAILED`.

#### Scenario: Checksum mismatch
- **WHEN** the downloaded archive's SHA-256 differs from the checksum file
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED` and `PLUGINS_DIR/<id>` does not exist

#### Scenario: Asset off GitHub
- **WHEN** a release's archive URL is not on `https://api.github.com`
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED` and the URL is not requested

#### Scenario: Asset unavailable
- **WHEN** the archive asset answers 404 because the release was deleted
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED`

### Requirement: Install validates archive contents
The archive MUST be at most 100 MiB. Each entry MUST be a regular file whose path is relative, has no `..` segment, and stays inside the plugin folder. Directory entries MAY be skipped. The archive MUST hold `plugin.json` at its root. That manifest MUST satisfy the host's manifest rules, and its `id` and `version` MUST equal the installed release. Any violation MUST respond `502` with `PLUGIN_ARCHIVE_INVALID`.

#### Scenario: Path traversal
- **WHEN** the archive holds an entry `../evil.js`
- **THEN** the response is `502` and `PLUGIN_ARCHIVE_INVALID` and no file is written outside the staging area

#### Scenario: Symbolic link
- **WHEN** the archive holds a symbolic link entry
- **THEN** the response is `502` and `PLUGIN_ARCHIVE_INVALID`

#### Scenario: Manifest mismatch
- **WHEN** the release is `hello-plugin` `0.1.0` and the archive's `plugin.json` has version `0.0.9`
- **THEN** the response is `502` and `PLUGIN_ARCHIVE_INVALID` and `PLUGINS_DIR/hello-plugin` does not exist

### Requirement: Install is atomic on disk
The archive MUST be extracted into a staging folder inside `PLUGINS_DIR` that boot discovery never loads, and MUST appear at `PLUGINS_DIR/<pluginId>` only through one rename after every check has passed. Any failure MUST remove the staging folder. Leftover staging folders MUST be removed on boot.

#### Scenario: Failure leaves no plugin folder
- **WHEN** an install fails at any step before the rename
- **THEN** `PLUGINS_DIR/<pluginId>` does not exist and no staging folder remains

#### Scenario: Crash leftovers are cleaned
- **WHEN** the API boots and a staging folder from an interrupted install exists
- **THEN** that folder is removed and is not discovered as a plugin

### Requirement: Installed plugin is enabled and launched
After the rename, the install MUST upsert `PluginInstall` for `pluginId` with `enabled` true and `source` `REGISTRY`, through Prisma Client, keeping an existing `personaUserId`. It MUST then launch the plugin as an enable through PATCH does, including the engines check, persona, plugin schema, and migrations. A failed launch MUST still respond `201`, with `install.running` false, and MUST keep the folder and row.

#### Scenario: Install starts the plugin
- **WHEN** an admin installs `hello-plugin` and its `start` succeeds
- **THEN** the item has `install.enabled` true, `install.running` true and `install.source` `REGISTRY`, and its routes are served without an API restart

#### Scenario: Launch fails after install
- **WHEN** an installed plugin's `start` throws
- **THEN** the response is `201` with `install.running` false, and `PLUGINS_DIR/<id>` and its row remain

#### Scenario: Earlier disabled row
- **WHEN** a `plugin_installs` row for `hello-plugin` with `enabled` false and `source` `LOCAL` exists, its folder is missing, and an admin installs it
- **THEN** the row becomes `enabled` true and `source` `REGISTRY` and keeps its `personaUserId`

### Requirement: Admin updates a registry plugin to the latest release
An authenticated `ADMIN` MUST update through `POST /api/v1/plugins/:pluginId/update` with no body. The host MUST target the plugin's registry `latestVersion` and MUST NOT accept a version. On success the response MUST be `200` with the plugin's list item. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`. A `pluginId` with no `plugin_installs` row MUST receive `404` and `PLUGIN_NOT_FOUND`. A plugin that is not managed MUST receive `409` and `PLUGIN_NOT_MANAGED`. The index MUST be read fresh once before the host decides that the plugin has no registry entry; a missing entry MUST respond `404` and `PLUGIN_NOT_IN_REGISTRY`, an unreadable registry `503` and `PLUGIN_REGISTRY_UNAVAILABLE`, and a null `latestVersion` `422` and `PLUGIN_INCOMPATIBLE`. When the on-disk manifest version equals `latestVersion`, or is higher, the host MUST respond `409` with `PLUGIN_UP_TO_DATE` and change nothing.

#### Scenario: Update to latest
- **WHEN** `hello-plugin` `0.1.0` is installed from the registry, `latestVersion` is `0.2.0`, and an admin POSTs `/api/v1/plugins/hello-plugin/update`
- **THEN** the response is `200` and the item's `install.version` is `0.2.0`

#### Scenario: Already current
- **WHEN** the installed version equals `latestVersion`
- **THEN** the response is `409` and `PLUGIN_UP_TO_DATE` and nothing is downloaded

#### Scenario: No downgrade
- **WHEN** the installed version is `0.3.0` and `latestVersion` is `0.2.0`
- **THEN** the response is `409` and `PLUGIN_UP_TO_DATE` and the folder is unchanged

#### Scenario: Not in registry
- **WHEN** a registry-sourced plugin's id is missing from a freshly read index
- **THEN** the response is `404` and `PLUGIN_NOT_IN_REGISTRY`

#### Scenario: Registry down
- **WHEN** no index can be read
- **THEN** the response is `503` and `PLUGIN_REGISTRY_UNAVAILABLE` and the running plugin is not stopped

#### Scenario: Body is rejected
- **WHEN** an admin POSTs the update with a body containing `version`
- **THEN** the response is `422` and `VALIDATION_FAILED` and nothing is downloaded

### Requirement: Update verifies before it replaces
The host MUST download, checksum-verify, validate and extract the target release into the staging area with the same rules as install, while the current version keeps running. A failure in any of those steps MUST respond with the install error code for that failure (`PLUGIN_DOWNLOAD_FAILED` or `PLUGIN_ARCHIVE_INVALID`), MUST remove the staging folder, and MUST NOT stop the plugin or touch `PLUGINS_DIR/<pluginId>`.

#### Scenario: Bad checksum leaves the plugin running
- **WHEN** the new archive's SHA-256 differs from its checksum file
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED`, the old version is still running and its folder is unchanged

#### Scenario: Manifest mismatch
- **WHEN** the new archive's `plugin.json` version differs from the release version
- **THEN** the response is `502` and `PLUGIN_ARCHIVE_INVALID` and the old version is still running

### Requirement: Update swaps the folder and relaunches
After verification the host MUST stop the plugin's worker if one is running, rename `PLUGINS_DIR/<pluginId>` to a backup folder inside the staging area, rename the verified folder to `PLUGINS_DIR/<pluginId>`, and, when the row is `enabled`, launch the plugin exactly as an enable does, including the engines check, persona, plugin schema and migrations. A disabled plugin MUST be swapped without being started. After a successful launch, or for a disabled plugin, the host MUST remove the backup folder and keep the row, `enabled`, `source` and `personaUserId` unchanged.

#### Scenario: Enabled plugin is relaunched with migrations
- **WHEN** an enabled `storage` plugin is updated and the new release ships a migration
- **THEN** the new worker's `start` receives `db.migrate` true and the migration is applied

#### Scenario: Disabled plugin stays stopped
- **WHEN** a disabled plugin is updated
- **THEN** its folder holds the new release, no worker is started, and `enabled` is still false

#### Scenario: Backup is cleaned
- **WHEN** an update succeeds
- **THEN** no backup folder remains in the staging area

### Requirement: Failed update restores the previous folder
When the swap or the launch fails (the engines check, persona creation, migration, `start` error or `PLUGIN_START_TIMEOUT_MS`), the host MUST remove the new folder, rename the backup back to `PLUGINS_DIR/<pluginId>`, leave the plugin not running, leave `enabled` unchanged, and respond `500` with `PLUGIN_UPDATE_FAILED`. The host MUST NOT start the restored version. Database migrations that already ran MUST NOT be reverted.

#### Scenario: New release fails to start
- **WHEN** the new release's `start` throws
- **THEN** the response is `500` and `PLUGIN_UPDATE_FAILED`, `PLUGINS_DIR/<id>` holds the previous version, `install.running` is false and `install.enabled` is still true

#### Scenario: Migration fails
- **WHEN** a migration of the new release fails
- **THEN** the previous folder is restored, the plugin is not running, and the failed migration is not rolled back by the host

#### Scenario: Restored plugin can be started by hand
- **WHEN** a failed update was followed by an admin PATCH with `enabled` false and then true
- **THEN** the previous version is launched like any enable

### Requirement: Boot recovers an interrupted update
On API start, before leftover staging folders are removed, the host MUST look in the staging area for update backup folders (`<pluginId>-old`). For each one whose `PLUGINS_DIR/<pluginId>` does not exist, the host MUST rename the backup back to `PLUGINS_DIR/<pluginId>`. A backup whose target exists MUST be removed with the rest of the staging area. This supersedes the plain cleanup of the staging area only for backups.

#### Scenario: Crash between the two renames
- **WHEN** the API stopped after the old folder was moved to `.staging/hello-plugin-old` and before the new one was renamed in, and the API starts again
- **THEN** `PLUGINS_DIR/hello-plugin` holds the old version again and boot discovery finds it

#### Scenario: Backup of a finished update
- **WHEN** a leftover `.staging/hello-plugin-old` exists and `PLUGINS_DIR/hello-plugin` exists
- **THEN** the backup is removed and the plugin folder is unchanged
