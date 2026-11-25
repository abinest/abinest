# Proposal

## Why

Self-hosters have no way to learn that a newer abinest release exists. They only find out by watching the GitHub repository. Admins should see a new stable release inside the panel without doing anything. This should work on a default install, where notifications and Redis are off.

## What Changes

- The API checks GitHub Releases of the fixed repository `abinest/abinest` for the latest stable release. It compares that version with the running core version (`@abinest/api` `package.json`) using semver.
- The check runs on demand. An admin's panel request triggers it. The result is cached in memory for 24 hours. Concurrent callers share one GitHub request. When GitHub fails, the last good result is served. The API needs no timer, no queue, and no Redis.
- New admin-only endpoint `GET /system/update`. It always answers `200` with `status` `available`, `current`, or `unknown`, plus the current version and, when known, the latest version, the release URL, and the check time.
- New env var `UPDATE_CHECK_ENABLED`, default `true`. When it is `false`, or when `NODE_ENV=development`, the API never calls GitHub and reports `unknown`. Snapshot and prerelease builds also report `unknown`.
- The panel shows a dismissible banner in the app shell to admins when an update is available. The banner links to the release notes.
- Dismissal is per version and per admin. It is stored in a new preference key, `system.dismissedUpdateVersion`, in the existing `user_preferences` table. A newer release shows the banner again.
- System preference keys (`system.*`) are filtered by role in the preferences service. `GET/PATCH /preferences` includes them only for `ADMIN` callers. A non-admin who sends one gets `403`. The Preferences page never renders them.
- Bruno requests for `GET /system/update` and for the admin-only preference field.
- No change to notifications, the bell, or email. No in-app update. The banner only tells the admin and links to the release.

## Capabilities

### New Capabilities

- `system-update-check`: How the API learns the latest stable abinest release, compares it with the running version, caches the result, and reports it to admins through `GET /system/update`. It also covers the `UPDATE_CHECK_ENABLED` switch.
- `panel-update-banner`: The admin-only, per-version dismissible banner in the panel shell that announces an available update.

### Modified Capabilities

- `user-preferences`: The closed preference key set gains `system.dismissedUpdateVersion`. The preferences document carries `system.*` keys only for admins, and only admins may patch them.

## Impact

- **API:** new `apps/api/src/system/` feature (module, controller, service, GitHub release client). `env.schema.ts` and `AppConfigService` get `UPDATE_CHECK_ENABLED`. `UserPreferencesService` takes the caller's `AuthUser` and filters `system.*` keys by role on read and write. `semver` becomes a direct `@abinest/api` dependency if it is not one already.
- **Contracts:** new `system` domain with the update status schema. The preference document and patch schemas gain an optional admin-only key.
- **Panel:** new update banner component mounted in `AppLayout.vue`, a `system.api.ts` client, a query key, and i18n strings for `en` and `tr`. The Preferences page skips `system.*` keys.
- **Persisted data:** no Prisma schema change, no migration, and no backfill. Dismissals are new rows in the existing `user_preferences` table under the new key. The delta specs state this explicitly.
- **Outbound network:** a production API with the check enabled sends at most one unauthenticated request per replica per 24 hours to `api.github.com`, and only after an admin opens the panel. It sends no token, no instance identifier, and no usage data.
- **Self-hosting:** a new env var in `apps/api/.env.example` and in the Compose and Swarm files. The `abinest/docs` pages for environment variables and the copied Compose and Swarm files need updates.
