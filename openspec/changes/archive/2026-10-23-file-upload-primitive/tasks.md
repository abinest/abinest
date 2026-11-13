# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/errors/error-code.ts` içine `FILE_NOT_FOUND` ekle, varsayılan status 404 yap. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 `packages/contracts/src/files/` altında `fileSchema` (`id`, `originalName`, `mimeType`, `byteSize`, `createdAt`; `storageKey` / `uploadedById` / `visibility` / `roomId` yok) ve mime/size sabitlerini tut. `fileVisibilitySchema` ve `uploadFileFieldsSchema` kaldır. `packages/contracts/src/index.ts` re-export etsin. `pnpm --filter @abinest/contracts build` ve typecheck geçtiğini doğrula.

## 2. Prisma

- [x] 2.1 `schema.prisma` `File` modelinden `visibility` ve `roomId` kaldır; `FileVisibility` enum ve `Room.files` ilişkisini kaldır. `uploadedById` Restrict, unique `storageKey`, `uploadedById` index, `@@map("files")` kalsın. `pnpm --filter @abinest/api exec prisma validate` geçtiğini doğrula.
- [x] 2.2 Create-only migration ile şemayı üret (`add-files` yoksa onu; varsa kolon/enum drop migration). SQL elle yazma/düzeltme. `pnpm --filter @abinest/api db:generate` çalıştır.

## 3. Files API

- [x] 3.1 `FilesService.upload` yalnız multipart `file`; max 10485760; mime allowlist; `putObject` sonra insert (`files/{id}`); insert fail'de `deleteObject`. `visibility` / `roomId` / `loadVisibleRoom` / `purgeByRoomIds` yok. `files.service.spec.ts` upload/validasyon dallarını doğrulasın. `pnpm --filter @abinest/api test -- files.service.spec.ts` geçtiğini doğrula.
- [x] 3.2 Metadata ve content: oturum zorunlu; yalnız yükleyen; `FILE_NOT_FOUND` / `STORAGE_OBJECT_NOT_FOUND` → `FILE_NOT_FOUND`; `Cache-Control: private, no-store`. `@Public()` ve optional JWT kaldır. Spec'i `files.service.spec.ts` ile doğrula.
- [x] 3.3 `DELETE /files/:id` yalnız yükleyen; object sonra satır; `204`. Liste/PATCH yok. Spec'i doğrula.

## 4. Workspace ayrımı

- [x] 4.1 `WorkspacesModule` / `WorkspacesService` içinden `FilesModule` import, `purgeByRoomIds` ve `@Optional() FilesService` kaldır. `workspaces.service.spec.ts` eski purge beklentilerini geri al. `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` geçtiğini doğrula.

## 5. Kablo, Bruno, i18n

- [x] 5.1 `AppModule` `STORAGE_ENABLED === "true"` iken `FilesModule` yüklensin. Path'ler `POST/GET/DELETE /files`, `GET /files/:id/content`.
- [x] 5.2 `bruno/files/` upload (visibility/roomId yok), get, content, delete — hepsi bearer. Klasörün durduğunu doğrula.
- [x] 5.3 Panel `en.ts` / `tr.ts` `errors.FILE_NOT_FOUND`. Composer/avatar ekleme.

## 6. Doğrulama

- [x] 6.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/api test` geçtiğini doğrula.
