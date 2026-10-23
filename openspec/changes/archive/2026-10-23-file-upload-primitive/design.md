# Design

## Context

`StorageModule` `STORAGE_ENABLED` ile opt-in; `STORAGE_SERVICE` → `StorageService` (`S3StorageService`). HTTP file ucu ve `File` satırı bu change ile gelir. Oda görünürlüğü (`loadVisibleRoom`) ve public/private politikası File'a bağlanmaz; sonraki wrapper'lar (RoomFile, avatar, …) kendi ACL'lerini uygular. Bkz. proposal.md. Şema alanları `specs/files/spec.md` içinde.

## Goals / Non-Goals

**Goals:**

- File HTTP API yalnız `StorageService.putObject` / `getObject` / `deleteObject` kullansın; client storage URL görmesin.
- Metadata ve content yalnız yükleyen + oturum ile okunsun.
- Şema ve API `visibility` / `roomId` taşımansın.

**Non-Goals:**

- Room/avatar/message wrapper, public content, oda silmede blob purge, presigned URL, thumbnail, Range, liste, replace.

## Decisions

### Modül ve opt-in

`apps/api/src/files/` (`FilesModule`, controller, service, mapper). `AppModule` `STORAGE_ENABLED === "true"` iken `StorageModule` + `FilesModule` yükler. `WorkspacesModule` Files'a bağlanmaz.

### Multipart yükleme

`POST /files` `FileInterceptor("file")`, limit 10485760. Ek form alanı yok. `cuid`-benzeri id, `storageKey` `files/{id}`. Önce `putObject`, sonra insert; insert fail → `deleteObject`.

### Okuma / silme

Tüm uçlar JWT ister (`@Public()` yok). Metadata, content ve delete yalnız `uploadedById === caller`. Başkası / eksik id → `FILE_NOT_FOUND`. Content: `Cache-Control: private, no-store`. Image mime `inline`, diğerleri `attachment`.

```mermaid
sequenceDiagram
  participant Client
  participant FilesAPI
  participant DB
  participant Storage

  Client->>FilesAPI: POST /files multipart Bearer
  FilesAPI->>Storage: putObject files/{id}
  FilesAPI->>DB: insert File
  FilesAPI-->>Client: 201 metadata

  Client->>FilesAPI: GET /files/:id/content Bearer
  FilesAPI->>DB: File by id
  alt not uploader
    FilesAPI-->>Client: 404 FILE_NOT_FOUND
  else uploader
    FilesAPI->>Storage: getObject
    FilesAPI-->>Client: 200 bytes private no-store
  end
```

### Wrapper sınırı

Public `<img>` veya oda üyesi okuma File route'undan çıkmaz. Wrapper kendi HTTP ucunu açar, içeride `FilesService` veya storage kullanır; ACL orada yaşar.

### Sözleşme

`fileSchema`: `id`, `originalName`, `mimeType`, `byteSize`, `createdAt`. `FILE_NOT_FOUND` → 404. Boyut/mime → `VALIDATION_FAILED`. Content'te `STORAGE_OBJECT_NOT_FOUND` → `FILE_NOT_FOUND`.

## Risks / Trade-offs

- [Primitive content public degil] → Avatar/oda eki wrapper route ister; bilerek ertelendi.
- [putObject sonrasi process olur] → Orphan object; v1 GC yok.
- [Onceki taslakta visibility/roomId vardi] → Create-only follow-up migration kolonlari/enum'u dusurur; hard-reset tercih.

## Migration Plan

Create-only `add-files` (veya mevcutsa follow-up drop migration). Backfill yok. Dev/local hard reset. Geri alma: `FilesModule` + route'lari kaldirmak.

## Open Questions

Yok.
