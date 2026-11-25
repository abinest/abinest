# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/add-update-check` from the current HEAD and verify with `git branch --show-current`.

## 1. Contracts

- [x] 1.1 Add `packages/contracts/src/system/update-status.schema.ts` with `stableVersionSchema` (`X.Y.Z`, no leading zeros, no prerelease or build suffix) and `updateStatusSchema` / `UpdateStatus` (`status`, `current`, nullable `latest`, `releaseUrl`, `checkedAt`). Export it through `system/index.ts` and the root `index.ts`. Verify with a contracts test that accepts `1.4.0` and rejects `v1.4.0`, `1.4`, `01.4.0`, and `1.4.0-rc.1`.
- [x] 1.2 Per design D5: in `preference.schema.ts`, add `SYSTEM_PREFERENCE_KEYS`, `SYSTEM_PREFERENCE_KEY_LIST` and `isSystemPreferenceKey`. Add the key to `userPreferencesSchema` as `.nullable().optional()` and to `updatePreferencesSchema` as `.optional()`. `PREFERENCE_KEYS` and `defaultUserPreferences` stay user-only. Verify with a contracts test: the document parses with and without the key, a patch with only `1.4.0` parses, `"latest"` and `"1.4.0-rc.1"` fail, and `PREFERENCE_KEYS` has no system key. `pnpm exec turbo run build --filter @abinest/contracts` succeeds.

## 2. Preference key in the API

- [x] 2.1 Per design D5a: change `UserPreferencesService.resolve` / `applyPatch` to take `AuthUser`. Load system rows only for admins and map invalid values to `null`. Reject `system.*` keys from non-admins with `AUTH_INSUFFICIENT_ROLE` before any write. Remove the `/preferences/system` routes and DTO. Verify with `test/preferences/user-preferences.service.spec.ts`: a `USER` document has no system key and its query never asks for one; an `ADMIN` gets no row → `null`, a valid row, and a corrupt row → `null`; an admin single-key upsert; and a `USER` mixed patch → `AUTH_INSUFFICIENT_ROLE` with no upsert.
- [x] 2.2 Bruno: delete `system-get.bru`, `system-update.bru` and `system-update-invalid.bru`. Update `get.bru` and `update.bru` to note that the system key appears only for admins and to round-trip `1.4.0` (the collection runs as the bootstrap admin). Replace `update-system-key-invalid.bru` with a `422` check for `"1.4.0-rc.1"`. Verify the files match the Zod schemas.

## 3. Update check in the API

- [x] 3.1 Add `UPDATE_CHECK_ENABLED: boolFromEnv("true")` to `env.schema.ts` and an `updateCheckEnabled` getter to `AppConfigService`. Verify with `test/config/env.schema.spec.ts` cases: unset → `true`, `"false"` → `false`, `"yes"` → validation error.
- [x] 3.2 Add `semver` and `@types/semver` to `@abinest/api` with `pnpm --filter @abinest/api add semver` and `pnpm --filter @abinest/api add -D @types/semver`. Verify that `pnpm install` leaves the lockfile consistent.
- [x] 3.3 Implement `apps/api/src/system/update-check.service.ts` per design D1–D4:
  - injected `SYSTEM_UPDATE_FETCH`, `SYSTEM_CORE_VERSION`, and the Nest `CACHE_MANAGER` (`CacheModule.register()` in `SystemModule`);
  - fixed `abinest/abinest` `releases/latest` URL, 5 s timeout, no `Authorization` header;
  - feature-local Zod release schema in `system.types.ts` or `dto/`;
  - tag normalization;
  - skips for disabled, development, and prerelease `current`;
  - cache keys for the 24 h fresh result, the never-expiring last-good result, and a 15 min failure marker; plus a shared in-flight request.

  Running version comes from `findPackageVersion(__dirname, "@abinest/api")`. Verify with `test/system/update-check.service.spec.ts` covering every `system-update-check` scenario: newer, same, ahead, `1.9.0` vs `1.10.0`, `v` tag, non-semver tag, disabled, development, snapshot, fresh reuse, stale refresh, concurrent sharing, failure with and without last good, no auth header with `PLUGIN_REGISTRY_TOKEN` set, and no request at construction.
- [x] 3.4 Add `SystemController` (`GET /system/update`, `@Roles("ADMIN")`) and `SystemModule`, and register the module in `app.module.ts`. Verify with `test/system/system.controller.spec.ts` (delegation) and an e2e or guard test showing `401` anonymous, `403` `USER`, and `200` `ADMIN`.
- [x] 3.5 Add `bruno/system/folder.bru` and `bruno/system/update.bru` asserting `200` and the `status` / `current` properties. Verify the files exist and follow the collection's `{{baseUrl}}` convention.
- [x] 3.6 Add `UPDATE_CHECK_ENABLED` (commented, default `true`) to `apps/api/.env.example`, and as `${UPDATE_CHECK_ENABLED:-true}` to `infra/docker/compose/docker-compose.yml` and `infra/docker/swarm/stack.yml`. Verify with `docker compose -f infra/docker/compose/docker-compose.yml config --quiet` if Docker is available, otherwise by a YAML parse.

## 4. Panel banner

- [x] 4.1 Add `apps/panel/src/api/system.api.ts` (`getUpdateStatus` parsed with `updateStatusSchema`) and `queryKeys.system.update`. Verify with the panel typecheck.
- [x] 4.2 Add the `useUpdateBanner()` composable per design D7:
  - admin-gated query with 1 h `staleTime`, no refetch on window focus, no retry;
  - `visible` computed from the status and the shared `queryKeys.preferences` query;
  - dismiss mutation through `PATCH /preferences` that writes `queryKeys.preferences` from the response.

  Keep the `visible` rule in a pure helper under `apps/panel/src/lib/` and verify it with `test/lib/update-banner.spec.ts`: available and undismissed, same version dismissed, newer after dismissal, `current`, `unknown`, and loading.
- [x] 4.3 Add `components/layout/UpdateBanner.vue` and mount it in `AppLayout.vue` above the `RouterView`. It is a non-closable `NAlert type="info"` with a release-notes `NButton tag="a"` (`target="_blank" rel="noopener noreferrer"`) and a dismiss `NButton` with `loading`. Errors render in the alert via `useErrorMessage()` and success shows `useMessage().success`. Add `en` and `tr` strings. Verify that `test/lib/locales.spec.ts` passes (key parity) and panel lint and typecheck pass.
- [x] 4.4 Per design D5b, skip `system.*` keys in `PreferencesView.vue` when building sections, using `isSystemPreferenceKey`. Verify with a panel test on the section builder: an admin document with `system.dismissedUpdateVersion` yields only the appearance and notification sections.

## 5. Integration checks and docs

- [x] 5.1 Run `pnpm exec turbo run lint typecheck test --filter @abinest/contracts --filter @abinest/api --filter @abinest/panel` and `pnpm exec turbo run build --filter @abinest/contracts --filter @abinest/api --filter @abinest/panel`. Verify that all pass.
  Result on 2026-11-26: typecheck, test and build pass for all three packages (contracts 92, API 766 + 59, panel 128 + 36 tests). Lint passes for `@abinest/contracts` and for every file this change touches. Package lint for `@abinest/api` and `@abinest/panel` fails only on these existing problems in files this branch does not modify (`git diff main...HEAD` lists none of them):
  - `@abinest/api`, 44 problems (40 errors, 4 warnings), mostly `no-unsafe-*` and `require-await`: `src/auth/auth.controller.ts`, `src/auth/guards/csrf.guard.ts`, `src/auth/guards/session.guard.ts`, `src/image-process/image-profiles.ts`, `src/realtime/presence.service.ts`, `src/realtime/rooms.gateway.ts`, `test/auth/auth.service.spec.ts`, `test/auth/session.service.spec.ts`, `test/files/files.service.spec.ts`, `test/image-process/image-process.service.spec.ts`.
  - `@abinest/panel`, 4 problems (1 error, 3 warnings): `src/components/person/PersonHotspot.vue:35` (`'window' is not defined`, `no-undef`), plus `no-unnecessary-condition` warnings in `test/lib/pending-files.spec.ts` and `test/lib/room-mute.spec.ts`.
- [x] 5.2 Run `openspec validate add-update-check --strict` and verify that it passes.
- [x] 5.3 Update `abinest/docs` or, if that repo is not in the session, list the pages in the PR description:
  - `reference/environment-variables.md`: add `UPDATE_CHECK_ENABLED`, its default, and the outbound request it controls.
  - `self-hosting/upgrading.md`: the admin banner and how to disable it.
  - Re-copy `public/self-hosting/docker-compose.yml`, `stack.yml`, `compose.example.env`, and `swarm.example.env` from `infra/docker/`.

  Verify that each listed page mentions `UPDATE_CHECK_ENABLED`.

  Done in the local `abinest/docs` checkout (uncommitted). The Compose and Swarm copies keep their docs-specific headers, and only the body was re-copied from `infra/docker`. `vitepress build` passes.
