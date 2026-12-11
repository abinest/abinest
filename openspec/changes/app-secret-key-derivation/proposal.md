# Proposal

## Why

The API no longer issues JWTs, but its main secret is still called `JWT_ACCESS_SECRET`. That name misleads self-hosters and contributors. The raw secret signs CSRF cookies and search cursors and keys the email code hash, with no separation between these purposes. Because a CSRF cookie and a search cursor have the same `value.HMAC(secret, value)` shape, a signature made for one purpose passes verification for the other. A second variable, `SETTINGS_ENCRYPTION_KEY`, is optional. Without it, admins cannot save the SMTP password or the plugin registry token.

0.2.0 is due on 2026-12-13 and already renames and removes environment variables. Doing this now keeps every breaking environment change in one upgrade (GitHub issue #49).

## What Changes

- **BREAKING**: Rename `JWT_ACCESS_SECRET` to `APP_SECRET`. It stays required and must be at least 32 characters long. The old name is not read, and the API refuses to start when only `JWT_ACCESS_SECRET` is set.
- Derive one key per purpose from `APP_SECRET` with HKDF-SHA256: `csrf`, `search-cursor`, `email-code` and `system-settings`. The derivation is exposed through `AppConfigService`, and no code reads the raw secret.
- **BREAKING**: Remove `SETTINGS_ENCRYPTION_KEY`. Secret settings are encrypted with the `system-settings` key derived from `APP_SECRET`. A change of `APP_SECRET` makes the stored secrets `unreadable` until an admin enters them again.
- **BREAKING** (contracts): Remove `secretsWritable` from the `GET /system/settings` response and remove the `SETTINGS_SECRET_KEY_MISSING` error code. Secret settings can always be saved.
- Remove the disabled state of the panel's secret inputs and the locale text that belonged to it.
- Leave `APP_SECRET` empty in `apps/api/.env.example` and in the Compose and Swarm `.env.example` files, with a comment giving a command that generates a value. The current placeholder is long enough to pass validation.
- Remove the unused `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt` and `@types/passport-jwt` dependencies from `apps/api`.
- Rewrite the auth section of `.claude/rules/api.md` to describe the session cookie and CSRF model, and fix the `@Public()` comment.
- Update README, CONTRIBUTING, AGENTS.md, the Compose and Swarm files, and the `abinest/docs` pages.

No database schema changes. Data effects at upgrade:
- Secrets stored in `system_settings` under `SETTINGS_ENCRYPTION_KEY` (builds from `main` only, because 0.1 has no secret settings) become `unreadable`.
- Pending email codes (at most 15 minutes old) no longer verify.
- CSRF cookies held by open tabs fail until the page is reloaded.

Sessions are not affected.

## Capabilities

### New Capabilities
- `app-secret`: the required `APP_SECRET` environment variable, the keys derived from it per purpose, and their separation.

### Modified Capabilities
- `system-settings`: secrets are encrypted with a key derived from `APP_SECRET`. `SETTINGS_ENCRYPTION_KEY`, `secretsWritable` and `SETTINGS_SECRET_KEY_MISSING` are removed. A secret stored under another key still reads as `unreadable`.
- `panel-system-settings`: secret inputs no longer have a disabled state for a missing encryption key.

## Impact

- **API**: `src/config/env.schema.ts`, `src/config/app-config.service.ts`, `src/auth/csrf.ts`, `src/auth/guards/csrf.guard.ts`, `src/auth/auth.controller.ts`, `src/auth/email-code.ts`, `src/auth/email-code.service.ts`, `src/search/search-cursor.ts`, `src/search/search.service.ts`, `src/system-settings/settings-cipher.ts`, `src/system-settings/system-settings.service.ts`, `src/auth/decorators/public.decorator.ts`, and about 30 test files that build a config object by hand.
- **Contracts** (`@abinest/contracts`, versioned): `SystemSettingsResponse` loses `secretsWritable`, and `ErrorCode` loses `SETTINGS_SECRET_KEY_MISSING`.
- **Panel**: `SecretField.vue`, `EmailSettingsTab.vue`, `PluginsSettingsTab.vue`, `SystemSettingsView.vue`, `locales/en.ts`, `locales/tr.ts`, `test/components/system-settings.test.ts`.
- **Dependencies**: five packages are removed from `apps/api/package.json`, and the lockfile changes.
- **Infra and repository docs**: the three `.env.example` files, `infra/docker/compose/docker-compose.yml`, `infra/docker/swarm/stack.yml`, README, CONTRIBUTING, AGENTS.md, `.claude/rules/api.md`, and the pending `.changeset/system-settings.md`, which announces `SETTINGS_ENCRYPTION_KEY`.
- **`abinest/docs`**: `reference/environment-variables.md`, `self-hosting/docker-compose.md`, `self-hosting/docker-swarm.md`, `self-hosting/system-settings.md`, `self-hosting/upgrading.md`, and the copies in `public/self-hosting/`.
- **Outside the repository**: every local `apps/api/.env` and the cloud agent environment's install script must set `APP_SECRET` instead of `JWT_ACCESS_SECRET` and `SETTINGS_ENCRYPTION_KEY`, or the API does not start.
