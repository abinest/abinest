# Proposal

## Why

Self-hosters can only configure mail, sessions, the plugin registry, and the update check by editing environment variables and redeploying. That is the most common setup friction, and SMTP in particular is hard to get right without a way to test it. Admins should manage these settings in the panel, and the changes should take effect without a restart.

## What Changes

- New `system_settings` table that stores one JSON row per settings group. The closed group set is `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, and `storage`. Each group's schema, default, and secret fields live in one typed registry in `@abinest/contracts`.
- The database is the **only** source for migrated values. A group without a row resolves to its contract default. The API never reads environment variables for these values.
- **BREAKING:** these environment variables are removed and no longer read: `SESSION_TTL_DAYS`, `SESSION_IDLE_HOURS`, `MAIL_ENABLED`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `MAIL_APP_NAME`, `NOTIFICATION_EMAIL_ENABLED`, `PLUGIN_REGISTRY_REPO`, `PLUGIN_REGISTRY_TOKEN`, `PLUGIN_REGISTRY_CACHE_TTL_SECONDS`, `UPDATE_CHECK_ENABLED`, `STORAGE_PRESIGN_EXPIRES_SECONDS`. Nothing is imported from them on upgrade and no warning is logged. Mail and a private registry token are off until an admin sets them in the panel.
- New optional env var `SETTINGS_ENCRYPTION_KEY`. Secret fields (`mail.password`, `plugins.registryToken`) are encrypted with it at rest and are never returned by the API. Without the key, secret fields cannot be saved. A secret stored under a different key reports that it needs to be entered again.
- New admin-only endpoints: `GET /system/settings`, `PATCH /system/settings/:group`, and `POST /system/settings/mail/test`.
- Mail becomes runtime-configurable. `MailModule` always loads. The SMTP transport is built from the current `mail` group and rebuilt after a change. The notification email channel follows `notifications.emailEnabled`, which is only allowed when env `NOTIFICATION_ENABLED` is on and mail is enabled.
- Session TTLs, the plugin registry source, the update check switch, the application name, and the presign lifetime are read from settings on each use, so changes apply without a restart.
- New admin-only panel page `/settings` with the tabs General, Authentication, Email, Plugins, Updates, and About. About is read-only and shows the version and the infrastructure that stays in env (storage, notifications, realtime Redis, node env).
- Bruno requests for the new endpoints.

Infrastructure stays in env and is out of scope: database, secrets, port, CORS, Redis, notification queue, storage connection, plugin directory and watch, plugin worker limits, and the bootstrap admin.

## Capabilities

### New Capabilities

- `system-settings`: How instance-wide settings are stored per group, validated, resolved against defaults, cached, encrypted when secret, and read or written by admins through `/system/settings`.
- `mail-delivery`: How the API decides that mail is enabled, builds the SMTP transport from the `mail` settings group, rebuilds it on change, sends a test message, and gates the notification email channel.
- `panel-system-settings`: The admin-only settings page in the panel, its tabs, secret field handling, dependency hints, and the read-only About tab.

### Modified Capabilities

- `plugin-registry`: The registry repository, token, and cache TTL come from the `plugins` settings group instead of `PLUGIN_REGISTRY_*` env vars. Validation failures become `422` on write instead of boot failures, and changes apply without a restart.
- `system-update-check`: `UPDATE_CHECK_ENABLED` is replaced by `updates.checkEnabled`. This capability is still a delta in the unarchived change `add-update-check`, which must be archived before this change is archived.

## Impact

- **Persisted data:** new Prisma model `SystemSetting` mapped to `system_settings` (`key` unique `VarChar(120)`, `value Json`, nullable `updatedById` with `onDelete: SetNull` to `User`, `updatedAt`), plus the `User.systemSettingsUpdated` back-relation. Produced through the create-only migration script. No backfill and no data import. The delta specs list every schema change.
- **API:** new settings module (service, cache, crypto, controller). `env.schema.ts` and `AppConfigService` lose the migrated keys and gain `SETTINGS_ENCRYPTION_KEY`. `SessionService`, `PluginRegistryClient`, `UpdateCheckService`, `S3StorageService`, `MailService`, `SmtpMailTransport`, and `EmailChannel` read settings instead of env. `app.module.ts` and `notification.module.ts` stop gating `MailModule` and `EmailChannel` on `process.env`.
- **Contracts:** new `system/settings` domain with the group registry, per-group schemas, the redacted read shape, and patch schemas.
- **Panel:** new `SystemSettingsView` route, a Settings entry in the admin section of `UserMenu.vue`, `system.api.ts` additions, query keys, and `en`/`tr` strings.
- **Self-hosting:** the removed variables leave `apps/api/.env.example`, `infra/docker/compose`, and `infra/docker/swarm`. `SETTINGS_ENCRYPTION_KEY` is added. The `abinest/docs` environment reference, the copied Compose and Swarm files, and an upgrade note need updates.
- **Development:** local Mailpit is no longer set up by `.env`. Developers configure it once in the Email tab.
