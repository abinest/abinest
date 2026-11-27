# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/add-fs-storage` from the current HEAD and verify `git branch --show-current` prints it

## 1. Configuration

- [x] 1.1 In `apps/api/src/config/env.schema.ts`, add `STORAGE_DRIVER` (`fs`|`s3`, default `fs`) and optional `STORAGE_DIR`, key the S3 `superRefine` checks on `STORAGE_DRIVER === "s3"` with messages naming `STORAGE_DRIVER=s3`, remove `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL`, and update the header comment. Extend `apps/api/test/config/env.schema.spec.ts` to cover: default `fs`, unknown driver fails naming `STORAGE_DRIVER`, `s3` with a missing bucket fails naming `STORAGE_BUCKET`, `fs` without S3 vars passes, and leftover `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL` are stripped without a warning or error. Verify the spec passes.
- [x] 1.2 In `AppConfigService`, replace `storageEnabled` and the S3-only `storage` getter with `storageDriver` and a `storage` getter that returns the `fs` or `s3` union from design.md. Resolve `dir` from `STORAGE_DIR` or `<api package root>/data/storage`, and expose which of the four S3 connection variables are set (names only). Add unit tests for the default dir, a relative `STORAGE_DIR` resolved against the working directory, and the s3 shape. Verify they pass.

## 2. Storage contract and backends

- [x] 2.1 Trim `apps/api/src/storage/storage.types.ts` to `putObject` (returns `void`, input `key`, `body`, `contentType?`, `contentLength?`), `getObject` (returns `{ body, size }`), `deleteObject` and `deleteObjects`, and remove the unused types. Update the doc comments to name both backends. Verify `pnpm exec turbo run typecheck --filter @abinest/api` reports only errors in the files that later tasks change.
- [x] 2.2 Slim `S3StorageService` to the trimmed contract. Remove list, stat, exists, buffer reads, `publicUrl`, `toMetadata`, `normalizeEtag` and their SDK imports, build the client from the `s3` config variant, and return `ContentLength` as `size`. Add or update unit tests with a mocked `S3Client` for put, get (size and `STORAGE_OBJECT_NOT_FOUND`), delete and delete-many (empty list sends nothing). Verify they pass.
- [x] 2.3 Add `FsStorageService` (`apps/api/src/storage/fs-storage.service.ts`) per design.md: key validation, atomic temp-file write and rename under `<root>/.tmp`, stat and stream reads, idempotent deletes, and in `onModuleInit` mkdir, `W_OK` check (error names `STORAGE_DIR`), clearing `.tmp`, and the unused S3 variables warning (names only). Add tests against a temp directory that cover each `storage-backend` scenario: round trip with size, replace, failed stream leaves the previous object, missing key not found, traversal keys (`../x`, `/abs`, `a//b`, `.tmp/x`, `a\\b`, NUL) rejected with nothing touched, delete of a missing key, delete-many with a missing key, unwritable root fails, warning lists names without values. Verify they pass.
- [x] 2.4 Change `StorageModule` to bind `STORAGE_SERVICE` with a `useFactory` that picks the class from `AppConfigService.storage.driver`, and import `StorageModule` and `FilesModule` unconditionally in `app.module.ts`. Add a module test that resolves `STORAGE_SERVICE` as `FsStorageService` by default and as `S3StorageService` with `STORAGE_DRIVER=s3`. Verify it passes.

## 3. Consumers

- [x] 3.1 In `FilesService`, `AuthService` and `MessageFilesService`, inject `STORAGE_SERVICE` without `@Optional()`, and remove `requireStorage()`, the "storage is not available" branches and the `fileIds` rejection for disabled storage. Update the avatar controller comments that mention `STORAGE_ENABLED`. Update `auth.service.spec.ts`, `message-files.service.spec.ts`, `messages.service.spec.ts`, `messages.module.spec.ts` and the files tests to the trimmed contract, and drop the storage-disabled cases. Add a case where `fileIds` is accepted with no storage-related env set. Verify `pnpm exec turbo run test --filter @abinest/api` passes.

## 4. System settings runtime and panel

- [ ] 4.1 In `packages/contracts/src/system/settings.schema.ts`, replace `runtime.storageEnabled` with `runtime.storageDriver: z.enum(["fs", "s3"])`, and update `packages/contracts/test/system/settings.schema.spec.ts`. Verify the contracts tests and build pass.
- [ ] 4.2 In `SystemSettingsService`, fill `runtime.storageDriver` from `AppConfigService.storageDriver`. Update `system-settings.service.spec.ts` and `test/system/system-settings.http.spec.ts` for the `fs` default and `s3`, and assert there is no `storageEnabled`. Verify they pass.
- [ ] 4.3 In `AboutSettingsTab.vue`, show the storage driver as "Local filesystem" or "S3-compatible bucket" with new `systemSettings.about.*` keys in `en.ts` and `tr.ts`, and remove the storage on/off usage. Update `apps/panel/test/components/system-settings.test.ts`. Verify the panel tests pass.
- [ ] 4.4 Remove `ensureFilesAvailable` and the `/files/availability-probe` call from `apps/panel/src/api/files.api.ts`, and make `MessageComposer.vue` and `ThreadComposer.vue` derive `attachmentsEnabled` from edit mode only. Update or add composer tests that show the attach control without a probe request. Verify the panel tests pass.

## 5. Environment files and infra

- [ ] 5.1 Update `apps/api/.env.example`: remove `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL`, and document `STORAGE_DRIVER` (default `fs`), `STORAGE_DIR` and the S3 block required with `s3`, including the single-replica note for `fs`. Verify that `grep -rn "STORAGE_ENABLED\|STORAGE_PUBLIC_URL" apps packages infra` matches only the leftover-variable tests.
- [ ] 5.2 Update `infra/docker/compose/docker-compose.yml`, `infra/docker/compose/.env.example`, `infra/docker/swarm/stack.yml` and `infra/docker/swarm/.env.example`: pass `STORAGE_DRIVER` (default `fs`) and `STORAGE_DIR`, and drop `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL`. In the Swarm files, say that more than one API replica needs `s3` or a shared volume. Verify with `docker compose -f infra/docker/compose/docker-compose.yml config` using the example env.
- [ ] 5.3 In `infra/docker/dev/docker-compose.yml`, remove the anonymous-read bucket policy from `rustfs-init` and update its comment. Keep bucket creation for local S3 testing. Verify with `docker compose -f infra/docker/dev/docker-compose.yml config`.
- [ ] 5.4 Update `apps/api/README.md`, `AGENTS.md` (Cloud Agent section) and `.claude/rules/api.md` wherever they describe storage as opt-in or mention `STORAGE_ENABLED`. Verify with `grep -rn "STORAGE_ENABLED" README.md AGENTS.md CONTRIBUTING.md apps/api/README.md .claude/rules`, which should return nothing.

## 6. Integration checks

- [ ] 6.1 Run `pnpm exec turbo run lint typecheck test build --filter @abinest/api --filter @abinest/contracts --filter @abinest/panel` and verify all pass.
- [ ] 6.2 Run `openspec validate add-fs-storage --strict` and verify it reports the change as valid.

## 7. Documentation

- [ ] 7.1 Update `abinest/docs`, or list these pages in the PR description when the docs repo is not available: the self-hosting environment variable reference (`STORAGE_DRIVER`, `STORAGE_DIR`, the S3 block, the removed `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL`), the upgrade notes (set `STORAGE_DRIVER=s3` to keep a bucket, and objects are not moved between drivers), scaling (more than one replica needs `s3` or a shared volume), backups (include the `api-data` volume), and fresh copies of `infra/docker/compose` and `infra/docker/swarm` in `public/self-hosting/`. Verify each page is changed or listed.
