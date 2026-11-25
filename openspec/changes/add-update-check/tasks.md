# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/add-update-check` from the current HEAD and verify with `git branch --show-current`.

## 1. Contracts

- [x] 1.1 Add `packages/contracts/src/system/update-status.schema.ts` with `stableVersionSchema` (`X.Y.Z`, no leading zeros, no prerelease or build suffix) and `updateStatusSchema` / `UpdateStatus` (`status`, `current`, nullable `latest`, `releaseUrl`, `checkedAt`). Export it through `system/index.ts` and the root `index.ts`. Verify with a contracts test that accepts `1.4.0` and rejects `v1.4.0`, `1.4`, `01.4.0`, and `1.4.0-rc.1`.
- [x] 1.2 Extend `preference.schema.ts` with `SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion` in `PREFERENCE_KEYS`, nullable in `userPreferencesSchema`, optional in `updatePreferencesSchema`, and `null` in `defaultUserPreferences`. Verify with a contracts test that a patch with only that key parses, `"latest"` and `"1.4.0-rc.1"` fail, and `pnpm exec turbo run build --filter @abinest/contracts` succeeds.

## 2. Preference key in the API

- [x] 2.1 Add an `asVersion` reader to `preferencesFromRows` in `user-preferences.service.ts` that returns the stored value only when it parses with `stableVersionSchema`, else `null`. Verify with `test/preferences/user-preferences.service.spec.ts` cases for no row, a valid row, and a corrupt row (`42`). Also check that a patch with only `system.dismissedUpdateVersion` upserts that key and leaves the other rows unchanged.
- [x] 2.2 Update `bruno/preferences/get.bru` and `update.bru` to assert the `system.dismissedUpdateVersion` property, and add `bruno/preferences/update-dismissed-version-invalid.bru` expecting `422` for `"1.4.0-rc.1"`. Verify the files exist and their bodies match the Zod schema.

## 3. Update check in the API

- [ ] 3.1 Add `UPDATE_CHECK_ENABLED: boolFromEnv("true")` to `env.schema.ts` and an `updateCheckEnabled` getter to `AppConfigService`. Verify with `test/config/env.schema.spec.ts` cases: unset → `true`, `"false"` → `false`, `"yes"` → validation error.
- [ ] 3.2 Add `semver` and `@types/semver` to `@abinest/api` with `pnpm --filter @abinest/api add semver` and `pnpm --filter @abinest/api add -D @types/semver`. Verify that `pnpm install` leaves the lockfile consistent.
- [ ] 3.3 Implement `apps/api/src/system/update-check.service.ts` per design D1–D4:
  - injected `SYSTEM_UPDATE_FETCH` and clock;
  - fixed `abinest/abinest` `releases/latest` URL, 5 s timeout, no `Authorization` header;
  - feature-local Zod release schema in `system.types.ts` or `dto/`;
  - tag normalization;
  - skips for disabled, development, and prerelease `current`;
  - 24 h freshness, shared in-flight request, last-good fallback, and a 15 min failure cooldown.

  Running version comes from `findPackageVersion(__dirname, "@abinest/api")`. Verify with `test/system/update-check.service.spec.ts` covering every `system-update-check` scenario: newer, same, ahead, `1.9.0` vs `1.10.0`, `v` tag, non-semver tag, disabled, development, snapshot, fresh reuse, stale refresh, concurrent sharing, failure with and without last good, no auth header with `PLUGIN_REGISTRY_TOKEN` set, and no request at construction.
- [ ] 3.4 Add `SystemController` (`GET /system/update`, `@Roles("ADMIN")`) and `SystemModule`, and register the module in `app.module.ts`. Verify with `test/system/system.controller.spec.ts` (delegation) and an e2e or guard test showing `401` anonymous, `403` `USER`, and `200` `ADMIN`.
- [ ] 3.5 Add `bruno/system/folder.bru` and `bruno/system/update.bru` asserting `200` and the `status` / `current` properties. Verify the files exist and follow the collection's `{{baseUrl}}` convention.
- [ ] 3.6 Add `UPDATE_CHECK_ENABLED` (commented, default `true`) to `apps/api/.env.example`, and as `${UPDATE_CHECK_ENABLED:-true}` to `infra/docker/compose/docker-compose.yml` and `infra/docker/swarm/stack.yml`. Verify with `docker compose -f infra/docker/compose/docker-compose.yml config --quiet` if Docker is available, otherwise by a YAML parse.

## 4. Panel banner

- [ ] 4.1 Add `apps/panel/src/api/system.api.ts` (`getUpdateStatus` parsed with `updateStatusSchema`) and `queryKeys.system.update`. Verify with the panel typecheck.
- [ ] 4.2 Add the `useUpdateBanner()` composable per design D7:
  - admin-gated query with 1 h `staleTime`, no refetch on window focus, no retry;
  - `visible` computed from status plus the shared preferences query;
  - dismiss mutation that writes `queryKeys.preferences` from the response.

  Keep the `visible` rule in a pure helper under `apps/panel/src/lib/` and verify it with `test/lib/update-banner.spec.ts`: available and undismissed, same version dismissed, newer after dismissal, `current`, `unknown`, and loading.
- [ ] 4.3 Add `components/layout/UpdateBanner.vue` and mount it in `AppLayout.vue` above the `RouterView`. It is a non-closable `NAlert type="info"` with a release-notes `NButton tag="a"` (`target="_blank" rel="noopener noreferrer"`) and a dismiss `NButton` with `loading`. Errors render in the alert via `useErrorMessage()` and success shows `useMessage().success`. Add `en` and `tr` strings. Verify that `test/lib/locales.spec.ts` passes (key parity) and panel lint and typecheck pass.

## 5. Integration checks and docs

- [ ] 5.1 Run `pnpm exec turbo run lint typecheck test --filter @abinest/contracts --filter @abinest/api --filter @abinest/panel` and `pnpm exec turbo run build --filter @abinest/contracts --filter @abinest/api --filter @abinest/panel`. Verify that all pass.
- [ ] 5.2 Run `openspec validate add-update-check --strict` and verify that it passes.
- [ ] 5.3 Update `abinest/docs` or, if that repo is not in the session, list the pages in the PR description:
  - `reference/environment-variables.md`: add `UPDATE_CHECK_ENABLED`, its default, and the outbound request it controls.
  - `self-hosting/upgrading.md`: the admin banner and how to disable it.
  - Re-copy `public/self-hosting/docker-compose.yml`, `stack.yml`, `compose.example.env`, and `swarm.example.env` from `infra/docker/`.

  Verify that each listed page mentions `UPDATE_CHECK_ENABLED`.
