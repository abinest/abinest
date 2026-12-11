# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/app-secret-key-derivation` from the latest `origin/main` and verify `git status` shows the new branch with a clean tree

## 2. APP_SECRET and key derivation

- [x] 2.1 In `apps/api/src/config/env.schema.ts`, replace `JWT_ACCESS_SECRET` with a required `APP_SECRET` (min 32, error message names `APP_SECRET`), and remove `SETTINGS_ENCRYPTION_KEY`. Update `apps/api/test/config/env.schema.spec.ts` for every scenario of "APP_SECRET is required", including a 32-character `JWT_ACCESS_SECRET` without `APP_SECRET`. Verify the spec passes
- [x] 2.2 Add a pure derivation function and the `SecretPurpose` union (`csrf`, `search-cursor`, `email-code`, `system-settings`) in `apps/api/src/config/`. It runs HKDF-SHA256 over `APP_SECRET` with an empty salt, info `abinest/<purpose>/v1` and 32 bytes. Add `deriveKey(purpose)` to `AppConfigService`, memoized per purpose, and remove `jwtAccessSecret` and `settingsEncryptionKey`. Add a spec under `apps/api/test/config/` proving the four keys differ, the same secret gives the same keys, and `system-settings` matches the former `abinest/system-settings/v1` derivation for the same input. Verify it passes

## 3. Signing purposes

- [x] 3.1 Change `csrf.ts` to take a `Buffer` key, and use `deriveKey("csrf")` in `auth.controller.ts` and `guards/csrf.guard.ts`. Update `test/auth/guards/csrf.guard.spec.ts` and verify it passes
- [x] 3.2 Change `search-cursor.ts` to take a `Buffer` key and use `deriveKey("search-cursor")` in `search.service.ts`. Update `test/search/search.service.spec.ts`, `test/rooms/rooms.group-chat.integration.spec.ts` and `test/rooms/rooms.plugin-rooms.integration.spec.ts`, and verify they pass
- [x] 3.3 Change `hashEmailCode` in `email-code.ts` to take the derived `Buffer` key and drop its inner `HMAC(secret, "email-code")` step. Use `deriveKey("email-code")` in `email-code.service.ts`. Update `test/auth/email-code.spec.ts`, `test/auth/email-code.service.integration.spec.ts` and `test/auth/password-reset.integration.spec.ts`, and verify they pass
- [x] 3.4 Add a spec covering "A signature for one purpose is rejected for another": a search cursor sent as CSRF cookie and header is rejected by `CsrfGuard`, and a CSRF token sent as a people cursor yields an empty people section with a null `nextCursor`. Verify it passes
- [x] 3.5 Replace `jwtAccessSecret` and `JWT_ACCESS_SECRET` in every other API spec that mocks `AppConfigService` or the env: the `*.http.spec.ts` files, `test/calls/*`, `test/messages/messages.module.spec.ts`, `test/storage/storage.module.spec.ts` and `test/web/web-edge.spec.ts`. Build each mock's `deriveKey` from the pure derivation function. Verify `pnpm exec turbo run typecheck test --filter=@abinest/api` passes

## 4. Secret settings

- [x] 4.1 In `packages/contracts`, remove `secretsWritable` from the system settings response schema, and remove `SETTINGS_SECRET_KEY_MISSING` from `ErrorCode` and its status map. Update `test/system/settings.schema.spec.ts` and `test/errors/error-code.spec.ts`, and verify `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts` passes
- [x] 4.2 Make `SettingsCipher` derive its key with `deriveKey("system-settings")`. Remove `writable` and the missing-key branch of `encrypt()`, and keep `kid` and the `unreadable` read path. Remove `secretsWritable` from `system-settings.service.ts` and its response. Update `test/system-settings/settings-cipher.spec.ts`, `test/system-settings/system-settings.service.spec.ts` and `test/system/system-settings.http.spec.ts` for the modified and added `system-settings` scenarios: saving a secret on a fresh install, no `secretsWritable` field, and a value stored under another key reads as `unreadable`. Verify `pnpm exec turbo run lint typecheck test --filter=@abinest/api` passes

## 5. Panel secret inputs

- [x] 5.1 Remove the `writable` prop, the `:disabled` binding and the `keyMissing` note from `SecretField.vue`. Remove the `secretsWritable` prop from `EmailSettingsTab.vue` and `PluginsSettingsTab.vue` and its passing in `SystemSettingsView.vue`. Remove `systemSettings.secret.keyMissing` and `errors.SETTINGS_SECRET_KEY_MISSING` from `locales/en.ts` and `locales/tr.ts`. Update `apps/panel/test/components/system-settings.test.ts` for the rewritten "Key not configured" scenario, and verify `pnpm exec turbo run lint typecheck test --filter=@abinest/panel` passes

## 6. Dependencies and API rules

- [x] 6.1 Remove `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt` and `@types/passport-jwt` with `pnpm --filter @abinest/api remove ...`. Verify `apps/api/package.json` no longer lists them and `pnpm exec turbo run typecheck build --filter=@abinest/api` passes
- [x] 6.2 Rewrite the "Security & auth" section of `.claude/rules/api.md` for the opaque `sid` session cookie, the global `SessionGuard`, `CsrfGuard` and `RolesGuard`, the signed double-submit CSRF cookie, and per-purpose keys from `AppConfigService.deriveKey`. Fix the `@Public()` comment in `public.decorator.ts` to name the session guard. Verify neither file mentions JWT

## 7. Environment files and repository docs

- [x] 7.1 In `apps/api/.env.example` and in `infra/docker/compose/.env.example` and `infra/docker/swarm/.env.example`: set `APP_SECRET=` empty, with a comment that gives `openssl rand -base64 48` and says that changing it means re-entering secret settings. Remove `JWT_ACCESS_SECRET` and `SETTINGS_ENCRYPTION_KEY`. In `docker-compose.yml` and `stack.yml`, pass `APP_SECRET: ${APP_SECRET:?APP_SECRET is required}` and remove the other two variables. Verify `docker compose -f infra/docker/compose/docker-compose.yml --env-file infra/docker/compose/.env.example config` fails because `APP_SECRET` is required
- [x] 7.2 Update README, CONTRIBUTING and the Cloud Agent section of AGENTS.md (the dev `.env` holds `APP_SECRET`, and secret settings need nothing more). Remove the `SETTINGS_ENCRYPTION_KEY` bullet from the pending `.changeset/system-settings.md`. Verify `grep -rn "JWT_ACCESS_SECRET\|SETTINGS_ENCRYPTION_KEY\|jwtAccessSecret\|settingsEncryptionKey" --exclude-dir=node_modules --exclude-dir=dist .` finds matches only under `openspec/`, in `.changeset/` and in the negative cases of `apps/api/test/config/env.schema.spec.ts`

## 8. Changeset

- [x] 8.1 Add a changeset in `.changeset/` for `@abinest/api`, `@abinest/contracts` and `@abinest/panel` (minor) that starts with `**Breaking:**`. It covers the rename to `APP_SECRET`, the removal of `SETTINGS_ENCRYPTION_KEY`, `secretsWritable` and `SETTINGS_SECRET_KEY_MISSING`, the re-entry of saved secrets, and the removed dependencies. Verify `pnpm changeset status` lists it

## 9. abinest/docs

- [x] 9.1 In `abinest/docs`, update `reference/environment-variables.md` (`APP_SECRET` replaces `JWT_ACCESS_SECRET` and `SETTINGS_ENCRYPTION_KEY`; changing it re-requires secret settings and reloads open tabs), `self-hosting/docker-compose.md`, `self-hosting/docker-swarm.md` and `self-hosting/system-settings.md` (replace "The settings key" with the `APP_SECRET` warning). Add the rename and the removal to "Upgrading to 0.2" and its removed variables table in `self-hosting/upgrading.md`. Copy the new Compose and Swarm files and env examples into `public/self-hosting/`. Verify the docs site builds and `grep -rn "JWT_ACCESS_SECRET\|SETTINGS_ENCRYPTION_KEY"` outside `.vitepress/` and the upgrade page finds nothing

## 10. Verification

- [x] 10.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/api --filter=@abinest/contracts --filter=@abinest/panel` and verify every task passes

## 11. Pull request

- [x] 11.1 Commit the remaining work, push the branch, and open a pull request against `main`. The description lists the out-of-repository updates: every local `apps/api/.env` and the cloud agent environment install script must set `APP_SECRET`
