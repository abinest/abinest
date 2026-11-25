# Design

## Context

`StorageModule` is opt-in with `STORAGE_ENABLED`; `STORAGE_SERVICE` → `StorageService` (`S3StorageService`). The HTTP file endpoint and the `File` row come with this change. Room visibility (`loadVisibleRoom`) and the public/private policy are not tied to File; later wrappers (RoomFile, avatar, …) apply their own ACLs. See proposal.md. The schema fields are in `specs/files/spec.md`.

## Goals / Non-Goals

**Goals:**

- The File HTTP API uses only `StorageService.putObject` / `getObject` / `deleteObject`; the client never sees a storage URL.
- Metadata and content are read only by the uploader + a session.
- The schema and API do not carry `visibility` / `roomId`.

**Non-Goals:**

- Room/avatar/message wrapper, public content, blob purge on room deletion, presigned URL, thumbnail, Range, list, replace.

## Decisions

### Module and opt-in

`apps/api/src/files/` (`FilesModule`, controller, service, mapper). `AppModule` loads `StorageModule` + `FilesModule` when `STORAGE_ENABLED === "true"`. `WorkspacesModule` is not tied to Files.

### Multipart upload

`POST /files` `FileInterceptor("file")`, limit 10485760. No extra form fields. A `cuid`-like id, `storageKey` `files/{id}`. First `putObject`, then insert; if the insert fails → `deleteObject`.

### Read / delete

All endpoints require a JWT (no `@Public()`). Metadata, content and delete only when `uploadedById === caller`. Someone else's / a missing id → `FILE_NOT_FOUND`. Content: `Cache-Control: private, no-store`. Image mime is `inline`, the others `attachment`.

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

### Wrapper boundary

A public `<img>` or room-member read does not come out of the File route. A wrapper opens its own HTTP endpoint and uses `FilesService` or storage inside; the ACL lives there.

### Contract

`fileSchema`: `id`, `originalName`, `mimeType`, `byteSize`, `createdAt`. `FILE_NOT_FOUND` → 404. Size/mime → `VALIDATION_FAILED`. On content, `STORAGE_OBJECT_NOT_FOUND` → `FILE_NOT_FOUND`.

## Risks / Trade-offs

- [Primitive content is not public] → An avatar/room attachment needs a wrapper route; deliberately deferred.
- [The process dies after putObject] → An orphan object; no GC in v1.
- [An earlier draft had visibility/roomId] → A create-only follow-up migration drops the columns/enum; hard-reset preferred.

## Migration Plan

A create-only `add-files` (or, if it exists, a follow-up drop migration). No backfill. Dev/local hard reset. Rollback: remove `FilesModule` + the routes.

## Open Questions

None.
