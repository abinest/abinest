# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/add-system-settings` from `feat/add-update-check`, because this change modifies `system-update-check` and `SystemController`. Verify with `git branch --show-current`.

## 1. Contracts

- [x] 1.1 Add `packages/contracts/src/system/settings.schema.ts` per design D1: the `SYSTEM_SETTINGS` registry for `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, and `storage`, with Zod schemas, defaults, `.superRefine` rules (mail host when enabled, idle hours ≤ TTL days × 24), and secret field lists; plus `systemSettingGroupSchema`, `secretStateSchema`, per-group strict non-empty patch schemas (secrets `string | null`), resolved read shapes, and `systemSettingsResponseSchema` with `secretsWritable` and `runtime`. Export it through `system/index.ts`. Verify with `test/system/settings.schema.spec.ts`: every group parses `{}` to its spec defaults, every range bound from the `system-settings` spec is accepted or rejected, `{}` and unknown fields fail the patch schemas, and `null` is accepted only for secret fields.
- [x] 1.2 Add `MAIL_DISABLED` and `SETTINGS_SECRET_KEY_MISSING` to `packages/contracts/src/errors/error-code.ts`. Verify with `pnpm exec turbo run build --filter @abinest/contracts` and the existing error-code tests.

## 2. Persistence

- [x] 2.1 Add the `SystemSetting` model (`system_settings`: cuid `id`, unique `key VarChar(120)`, `value Json`, `updatedById String?` with `onDelete: SetNull` and an index, `createdAt`, `updatedAt`) and the `User` back-relation to `schema.prisma`. Generate the migration only with `pnpm --filter @abinest/api db:create-migration --name add_system_settings` (needs a reachable database) and do not hand-edit it. Agents never apply migrations. Verify that `prisma-lint` passes, that `db:generate` succeeds, and that the generated SQL creates only `system_settings`, its unique `key` index, the `updatedById` index, and the `SET NULL` foreign key.

## 3. Settings service and API

- [ ] 3.1 Add `SETTINGS_ENCRYPTION_KEY` (optional, min 32 characters) to `env.schema.ts` and a `settingsEncryptionKey` getter to `AppConfigService`. Verify in `test/config/env.schema.spec.ts`: unset parses, 16 characters fails, 32 characters parses.
- [ ] 3.2 Implement the secret codec per design D6 (HKDF-SHA256 → AES-256-GCM, `{ $enc: { v, kid, iv, tag, ct } }`, using `node:crypto` only). Verify with a unit spec: a round trip works, the ciphertext does not contain the plaintext, a different key gives `unreadable`, a tampered tag gives `unreadable`, and encrypting without a key throws `SETTINGS_SECRET_KEY_MISSING`.
- [ ] 3.3 Implement the `@Global()` `SystemSettingsModule` and `SystemSettingsService` per design D2–D4 and D7: a boot snapshot loaded in `onModuleInit`, synchronous `get(group)`, fallback to defaults for corrupt rows (log the key only), `patch(group, body, user)` with parse → merge (secrets: string sets, null clears, omitted keeps) → validate → encrypt → upsert with `updatedById` → swap snapshot → emit `system-settings.changed`, the runtime notifications rule, and a redacted read model. Verify with `test/system/system-settings.service.spec.ts` covering every `system-settings` scenario that the service owns: defaults, missing field, corrupt row, partial merge, password kept on an unrelated patch, clear without key, set without key → `SETTINGS_SECRET_KEY_MISSING`, a key change → `unreadable`, the notifications rule in both cases, a failed upsert leaving the snapshot unchanged, and no secret in thrown error details.
- [ ] 3.4 Add `GET /system/settings`, `PATCH /system/settings/:group`, and `POST /system/settings/mail/test` under the admin-only system controller (unknown group → `404 NOT_FOUND`, Zod errors in the shared `422` format), and register `SystemSettingsModule` in `app.module.ts`. Verify with a controller or e2e spec: `401` anonymous, `403` `USER`, `200` admin read with the `runtime` block, `422` for `{}` and unknown fields, and `404` for `theme`.
- [ ] 3.5 Add Bruno requests in `bruno/system/`: `settings-get.bru`, `settings-patch-auth.bru`, `settings-patch-invalid.bru` (`422`), `settings-patch-unknown-group.bru` (`404`), and `settings-mail-test.bru`. Verify that each file asserts its status and follows the `{{baseUrl}}` convention.

## 4. Move consumers off env

- [ ] 4.1 `SessionService` reads `auth.sessionTtlDays` and `auth.sessionIdleHours` from settings when each session is created or slid. Remove the `SESSION_*` env keys and getters. Verify with the session spec: a changed TTL applies to the next login without a rebuild, and an existing session keeps its `expiresAt`.
- [ ] 4.2 `PluginRegistryClient` reads the `plugins` group per request and clears its index cache on `system-settings.changed` for `plugins`. An unreadable token means anonymous requests. Remove the `PLUGIN_REGISTRY_*` env keys and getters. Update `test/plugins/plugin-registry.client.spec.ts` for every modified `plugin-registry` scenario, including the repo change and the unreadable token.
- [ ] 4.3 `UpdateCheckService` reads `updates.checkEnabled` per request, and the env key and getter are removed. Update `test/system/update-check.service.spec.ts`: disabled by setting, re-enabled at runtime, and no `Authorization` header while `plugins.registryToken` is set.
- [ ] 4.4 `S3StorageService` reads `storage.presignExpiresSeconds` per presign call. Remove `STORAGE_PRESIGN_EXPIRES_SECONDS` and `StorageConfig.presignExpiresSeconds`. Verify with the storage spec: the default lifetime follows the setting, and an explicit `expiresInSeconds` still wins.
- [ ] 4.5 Mail per design D5: import `MailModule` unconditionally. `MailService` throws `MAIL_DISABLED` while disabled and takes `appName` from `general`. `SmtpMailTransport` builds its transporter lazily from `mail`, authenticates per the `mail-delivery` rules, and closes it on `system-settings.changed` for `mail`. Remove the `MAIL_*` env keys, the `mail`/`mailEnabled` getters, and `MailConfig`. Verify with mail service and transport specs: disabled → `MAIL_DISABLED` with no transport call, a host change rebuilds the transporter, no auth when the user is empty, an empty password when it is unreadable, and the rendered `appName`.
- [ ] 4.6 `NotificationModule` always registers `EmailChannel`, and `isEnabled()` returns `env NOTIFICATION_ENABLED && notifications.emailEnabled && mail.enabled`. Remove `NOTIFICATION_EMAIL_ENABLED`. Verify with an email channel spec covering both `mail-delivery` channel scenarios.
- [ ] 4.7 Implement the mail test endpoint handler: a fixed `system-test` template sent to the caller's email, `204` on success, `422 MAIL_DISABLED`, and `502 MAIL_SEND_FAILED` without the password in the detail. Verify with a controller spec for each response.
- [ ] 4.8 Remove the dropped `superRefine` rules from `env.schema.ts` and update `test/config/env.schema.spec.ts`. Verify that a leftover `MAIL_HOST`, `SESSION_TTL_DAYS`, or `UPDATE_CHECK_ENABLED` parses without an error and produces no logging. Verify `pnpm exec turbo run typecheck lint test --filter @abinest/api` passes.

## 5. Self-hosting files and docs

- [ ] 5.1 Remove the migrated variables from `apps/api/.env.example`, `infra/docker/compose/docker-compose.yml`, and `infra/docker/swarm/stack.yml`, and add a commented `SETTINGS_ENCRYPTION_KEY` with a generation hint (`openssl rand -base64 48`). Verify with `docker compose -f infra/docker/compose/docker-compose.yml config --quiet` if Docker is available, otherwise with a YAML parse, and by grepping that none of the removed names remain.
- [ ] 5.2 Update `AGENTS.md` (Cloud Agent section) to say that local mail is set in Settings > Email and that `SETTINGS_ENCRYPTION_KEY` is needed for secrets. Verify by reading the section.
- [ ] 5.3 Update `abinest/docs`: the environment variables reference (removed vars, new key), the copied Compose and Swarm files, a "System settings" admin page, and an upgrade note for this release. If the docs repo is not available in the session, list these pages in the PR description instead. Verify that the docs build or that the PR description lists them.

## 6. Panel

- [ ] 6.1 Add `getSystemSettings`, `patchSystemSettings(group, body)`, and `sendTestMail` to `apps/panel/src/api/system.api.ts`, parsed with the contract schemas, plus `queryKeys.system.settings`. Verify with the panel typecheck.
- [ ] 6.2 Add the `settings` route (`meta.requiresRole: "ADMIN"`) and an admin-only Settings destination in `UserMenu.vue` next to Users and Plugins. Verify with a router or menu unit test: the admin sees the entry, and a `USER` is redirected to the dashboard.
- [ ] 6.3 Build `SystemSettingsView.vue` per design D8: tabs synced to `?tab=`, per-tab forms with a diff-based Save that sends one patch per changed group, contract validation before sending, server values applied after a save, and input kept when a save fails. Verify with a component test: Save disabled when unchanged, only changed fields sent, input kept on a `422`.
- [ ] 6.4 Secret inputs: never prefilled, state labels for set, not set, and needs re-entry, a Remove action that sends `null`, and the disabled state with the encryption key hint when `secretsWritable` is `false`. Verify with a component test for each state.
- [ ] 6.5 Email tab: a Send test email action enabled only when the stored mail is enabled and the tab is clean, with success and error feedback. The notification email toggle is disabled with the specific reason. Verify with a component test.
- [ ] 6.6 About tab: version, update status, `NODE_ENV`, and storage, notifications, and realtime Redis flags, all read-only. Verify with a component test that it renders no inputs.
- [ ] 6.7 Add the `en` and `tr` strings for the page, the tabs, the hints, and the `MAIL_DISABLED` and `SETTINGS_SECRET_KEY_MISSING` error codes. Verify `pnpm exec turbo run typecheck lint test --filter @abinest/panel` passes. Rendered UI checks are manual.

## 7. Integration

- [ ] 7.1 Run `pnpm exec turbo run typecheck lint test build` and `openspec validate add-system-settings --strict`. Both pass, except for the expected `system-update-check` archive notice.

## Workflow follow-up

- Archive `add-update-check` before archiving this change, because the `system-update-check` delta here modifies that capability.
- Manual check in the browser: configure Mailpit in Settings > Email, send a test email, change the session idle hours, and confirm that the About tab matches the env.
