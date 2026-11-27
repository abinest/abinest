# Proposal

## Why

File storage works only with an S3-compatible bucket today. Without one, storage is off and uploads, message attachments and avatars are unavailable. Most self-hosters run a single API container and should not have to run MinIO to attach a file. Storage should work out of the box on the local filesystem, and switch to a bucket when the operator chooses it.

## What Changes

- Add a filesystem storage backend that writes objects under a root directory. The root defaults to `data/storage` under the API package root, next to the default plugins directory. In the API image that is `/app/data/storage`, inside the existing `/app/data` volume.
- Add `STORAGE_DRIVER` with values `fs` and `s3`, defaulting to `fs`. With `s3`, `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` are required and boot fails without them. Add `STORAGE_DIR` to override the FS root.
- **BREAKING**: Remove `STORAGE_ENABLED`. Storage is always on. File upload, message attachments and avatars are always available, and the "storage disabled" behaviour is removed from the API and the panel. An install that ran with `STORAGE_ENABLED=false` now stores files on the filesystem after the upgrade. An install that ran with `STORAGE_ENABLED=true` must set `STORAGE_DRIVER=s3` to keep using its bucket. A leftover `STORAGE_ENABLED` does not fail boot.
- **BREAKING**: Remove `STORAGE_PUBLIC_URL` and the storage `publicUrl` operation. Nothing used them, and every read is authorized through the API. Remove the anonymous-read bucket policy from the dev MinIO setup that existed for those links.
- Trim the storage abstraction to the operations the system uses: put, get (body and size), delete, and delete many. Remove list, stat, exists and buffer reads, and the unused result fields (ETag, version id, object metadata).
- Log a boot warning when S3 variables are set while the driver is `fs`, so a forgotten `STORAGE_DRIVER=s3` is visible.
- Replace `runtime.storageEnabled` in `GET /system/settings` with `runtime.storageDriver` (`fs` or `s3`). The panel About tab shows the driver.
- Update the API `.env.example`, the Compose and Swarm files and their `.env.example` files.

Persisted data: no Prisma model, field, index or migration changes. `File.storageKey` and the avatar object keys keep their format and are used by both drivers. Existing objects are not copied between drivers.

## Capabilities

### New Capabilities
- `storage-backend`: how the API stores object bytes. Covers driver selection, required configuration per driver, the filesystem backend's root, key safety, atomic writes and idempotent deletes, the S3 backend, leftover variables, and the operations the abstraction offers.

### Modified Capabilities
- `files`: remove the requirement that file routes are unavailable when storage is disabled.
- `message-attachments`: remove the `fileIds` rejection and the hidden attach control for disabled storage.
- `user-profile`: remove the clauses that make avatar upload, read and delete unavailable when storage is disabled.
- `system-settings`: the runtime block reports the storage driver instead of whether storage is enabled.
- `panel-system-settings`: the About tab shows the storage driver instead of whether storage is enabled.

## Impact

- API: `src/storage/*` (new FS service, driver factory, trimmed `StorageService` types, slimmer S3 service), `src/config/env.schema.ts` and `app-config.service.ts`, `app.module.ts` (storage and files always imported), `auth.service.ts` and `message-files.service.ts` (storage no longer optional), `files.service.ts`, `system-settings.service.ts`, related tests.
- Contracts: `runtime.storageDriver` replaces `runtime.storageEnabled` in the system settings schema.
- Panel: the About tab, and the composer's files availability probe in `src/api/files.api.ts` and its callers.
- Infra: `apps/api/.env.example`, `infra/docker/compose/*`, `infra/docker/swarm/*`, the dev MinIO bucket setup in `infra/docker/dev/docker-compose.yml`.
- Dependencies: none added. `@aws-sdk/client-s3` stays for the S3 driver.
- Operations: the FS driver supports a single API replica unless the root sits on shared storage. Scaling the API needs S3 or a shared volume.
- Docs (`abinest/docs`): environment variable reference, upgrade notes, scaling note, and fresh copies of the Compose and Swarm files.
