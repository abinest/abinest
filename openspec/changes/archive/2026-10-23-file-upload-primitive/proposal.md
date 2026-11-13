# Proposal

## Why

Storage katmanı (`StorageService` + RustFS/S3) duruyor; dosya kaydı ve HTTP yükleme/serve yok. Avatar, oda eki ve benzeri tüketiciler ayrı change'lerde kendi wrapper'larıyla bu primitive'e bağlanacak. Önce generic uç ve şema kilitlenmezse her tüketici kendi upload yolunu açar.

## What Changes

- Prisma'ya `File` modeli eklenir: `uploadedById`, `originalName`, `mimeType`, `byteSize`, unique `storageKey`. `visibility`, `roomId`, `purpose` yoktur. Delta spec her kolon, ilişki, indeks, cascade ve migration kuralını sayar. Backfill yoktur.
- `POST /files` multipart ile yükler; byte'lar API üzerinden `StorageService.putObject`'e gider. Client RustFS/S3/presigned URL çağırmaz. Formda visibility / roomId alanı yoktur.
- `GET /files/:id` metadata, `GET /files/:id/content` gövde, `DELETE /files/:id` siler. Üçü de oturum ister; yalnız yükleyen erişir. Liste, replace, panel UI yoktur.
- Public/private ve oda erişimi bu change'in dışındadır; sonraki wrapper'lar (ör. RoomFile, avatar) kendi ACL'lerini uygular.
- Workspace/oda silme File satırlarını temizlemez (oda–dosya bağı yok).
- Panel ekranı yok. Tüketici bağları (avatar, mesaj eki, composer) bu change'in dışındadır.

## Capabilities

### New Capabilities

- `files`: Generic file primitive — yükleme, metadata, content stream, silme; yalnız yükleyen erişimi; şema. Erişim politikası ve oda bağı yok.

### Modified Capabilities

- _(yok)_ `workspace-rooms` aynı kalır.

## Impact

- `@abinest/contracts`: `fileSchema`, mime/size sabitleri; `FILE_NOT_FOUND`.
- `apps/api`: `File` + create-only migration; `src/files/` (`STORAGE_ENABLED` ile opt-in); birim testleri; `bruno/files/`.
- `apps/panel`: yalnız `FILE_NOT_FOUND` i18n. Dosya ekranı, composer, avatar yok.
- `room-messages`, `message-composer`, `workspace-rooms`, `admin-users` değişmez.
- `design.md` yükleme/serve akışını Mermaid ile gösterir; şema gerçeği spec'tedir.
