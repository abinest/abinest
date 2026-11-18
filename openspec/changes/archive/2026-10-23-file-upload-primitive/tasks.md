# Tasks

## 1. Contract

- [x] 1.1 Add `FILE_NOT_FOUND` to `packages/contracts/src/errors/error-code.ts` and set the default status to 404. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Under `packages/contracts/src/files/`, keep `fileSchema` (`id`, `originalName`, `mimeType`, `byteSize`, `createdAt`; no `storageKey` / `uploadedById` / `visibility` / `roomId`) and the mime/size constants. Remove `fileVisibilitySchema` and `uploadFileFieldsSchema`. `packages/contracts/src/index.ts` should re-export. Verify that `pnpm --filter @abinest/contracts build` and typecheck pass.

## 2. Prisma

- [x] 2.1 Remove `visibility` and `roomId` from the `schema.prisma` `File` model; remove the `FileVisibility` enum and the `Room.files` relation. `uploadedById` Restrict, unique `storageKey`, the `uploadedById` index and `@@map("files")` should stay. Verify that `pnpm --filter @abinest/api exec prisma validate` passes.
- [x] 2.2 Generate the schema with a create-only migration (`add-files` if it does not exist; if it does, a column/enum drop migration). Do not write/fix the SQL by hand. Run `pnpm --filter @abinest/api db:generate`.

## 3. Files API

- [x] 3.1 `FilesService.upload` should accept only the multipart `file`; max 10485760; mime allowlist; `putObject` then insert (`files/{id}`); `deleteObject` on insert failure. No `visibility` / `roomId` / `loadVisibleRoom` / `purgeByRoomIds`. `files.service.spec.ts` should verify the upload/validation branches. Verify that `pnpm --filter @abinest/api test -- files.service.spec.ts` passes.
- [x] 3.2 Metadata and content: a session is required; only the uploader; `FILE_NOT_FOUND` / `STORAGE_OBJECT_NOT_FOUND` → `FILE_NOT_FOUND`; `Cache-Control: private, no-store`. Remove `@Public()` and the optional JWT. Verify the spec with `files.service.spec.ts`.
- [x] 3.3 `DELETE /files/:id` only the uploader; the object, then the row; `204`. No list/PATCH. Verify the spec.

## 4. Workspace separation

- [x] 4.1 Remove the `FilesModule` import, `purgeByRoomIds` and `@Optional() FilesService` from `WorkspacesModule` / `WorkspacesService`. Revert the old purge expectations in `workspaces.service.spec.ts`. Verify that `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` passes.

## 5. Wiring, Bruno, i18n

- [x] 5.1 `AppModule` should load `FilesModule` when `STORAGE_ENABLED === "true"`. The paths are `POST/GET/DELETE /files`, `GET /files/:id/content`.
- [x] 5.2 `bruno/files/` upload (no visibility/roomId), get, content, delete — all bearer. Verify that the folder exists.
- [x] 5.3 Panel `en.ts` / `tr.ts` `errors.FILE_NOT_FOUND`. Do not add a composer/avatar.

## 6. Verification

- [x] 6.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/api test` pass.
