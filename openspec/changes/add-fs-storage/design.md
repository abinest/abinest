# Design

## Context

See proposal.md for the motivation. Today:

- `StorageModule` binds `STORAGE_SERVICE` to `S3StorageService`. `app.module.ts` imports `StorageModule` and `FilesModule` only when `process.env.STORAGE_ENABLED === "true"`.
- `AuthService` and `MessageFilesService` inject storage with `@Optional()` and throw `NOT_FOUND` when it is missing. The avatar controllers are always registered.
- The panel decides whether to offer the attach control by probing `GET /files/availability-probe` (`apps/panel/src/api/files.api.ts`). A `NOT_FOUND` code means files are off.
- `StorageService` has eight operations. Only `putObject` (2 callers), `getObject` (3), `deleteObject` (4) and `deleteObjects` (1) are used. Callers take the content type from the database (`File.mimeType`) or hardcode `image/webp`. From a read they use only the body stream and `metadata.size`. Nobody reads the `putObject` result.
- Object keys are generated server-side: `files/<cuid>` and `users/<userId>/avatar-<size>.webp`.
- `PLUGINS_DIR` defaults to `<api package root>/data/plugins` (`AppConfigService.pluginsDir`) and is checked for writability at boot by `preparePluginsDir`. In the image the package root is `/app`, and `/app/data` is a declared volume owned by the `nestjs` user. `apps/api/data/` is gitignored.

## Goals / Non-Goals

**Goals:**
- One `StorageService` contract with two complete implementations and no "not supported" branches.
- Misconfiguration fails at boot, not on the first upload.
- Consumers stop handling a missing storage service.

**Non-Goals:**
- Copying objects between drivers, or a CLI for it.
- Multi-replica FS (locking, shared volumes). It is documented, not handled.
- Pruning empty directories left after deletes.
- Serving files directly from disk or a CDN.

## Decisions

### Driver selection with a factory provider

```mermaid
flowchart TD
  Boot[API boot] --> Env[validateEnv]
  Env -->|STORAGE_DRIVER invalid, or s3 with a missing var| Fail[boot fails]
  Env --> Cfg[AppConfigService.storage]
  Cfg --> Factory["StorageModule useFactory"]
  Factory -->|driver = fs| Fs[FsStorageService]
  Factory -->|driver = s3| S3[S3StorageService]
  Fs --> Init["onModuleInit: mkdir root, check W_OK, clear .tmp, warn on unused S3 vars"]
  Init -->|not writable| Fail
  Fs --> Token[STORAGE_SERVICE]
  S3 --> Token
  Token --> Files[FilesService]
  Token --> Auth[AuthService avatars]
  Token --> Msg[MessageFilesService]
```

`StorageModule` stays `@Global` and binds `STORAGE_SERVICE` with `useFactory`, injecting `AppConfigService`, and constructs the class for the configured driver. `app.module.ts` imports `StorageModule` and `FilesModule` unconditionally.

`AppConfigService.storage` returns a discriminated union, `{ driver: "fs"; dir }` or `{ driver: "s3"; endpoint; region; bucket; accessKeyId; secretAccessKey; forcePathStyle }`, and `storageDriver` returns the driver for the system settings runtime block. `assertEnabled` for storage goes away.

Alternative considered: a dynamic `StorageModule.forRoot()` that reads `process.env` like `app.module` does today. Rejected because the factory reads the already validated config, and both classes stay plain injectables that are easy to test.

### Env schema

- `STORAGE_DRIVER: z.enum(["fs", "s3"])` behind `emptyToUndefined`, defaulting to `fs`.
- `STORAGE_DIR`: optional non-empty string. `AppConfigService` resolves it with `resolve()`, or falls back to `join(findPackageRoot(__dirname, "@abinest/api"), "data", "storage")`, the same way as `pluginsDir`.
- The `superRefine` block that keyed on `STORAGE_ENABLED` now keys on `STORAGE_DRIVER === "s3"`, with messages that name `STORAGE_DRIVER=s3`.
- `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL` are removed from the schema. Zod strips unknown keys, so leftovers are ignored without failing or logging, as the existing leftover test already asserts for other removed variables. That test gains both names.

### Unused S3 variable warning

When `driver = fs`, `FsStorageService.onModuleInit` logs one `warn` that lists which of `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` are set, by name only. These four stay in the schema as optional, so the config service can report whether they are set. `STORAGE_REGION` and `STORAGE_FORCE_PATH_STYLE` are excluded because Compose and Swarm pass them with defaults on every install.

### FS key to path mapping

`resolveKey(key)` rejects a key that is empty, starts with `/`, or contains `\` or `\0`. It splits on `/` and rejects a segment that is empty or starts with `.`. It joins the segments onto the root, then checks that the resolved path starts with `root + sep` as a second guard. Rejections throw `AppException(STORAGE_OPERATION_FAILED)` without touching the filesystem.

Rejecting a leading `.` also covers `.` and `..`, and keeps the `.tmp` directory out of the key space. Every key the system generates today passes.

### Atomic writes through a temp file in the root

`putObject` streams the body into `<root>/.tmp/<randomUUID>` with `stream.pipeline` and `createWriteStream`, creates the target's parent directory, then calls `rename` onto the final path. `rename` is atomic within one filesystem, and the temp file is in the same root, so readers see the old object or the new one and never a partial one. On any error the temp file is removed and the error maps to `STORAGE_OPERATION_FAILED`. `.tmp` is emptied in `onModuleInit` to drop leftovers from a crash.

`Buffer`, `Uint8Array` and `string` bodies go through `Readable.from` so there is one write path. `contentType` and `contentLength` are accepted for S3 and ignored by FS.

Alternative considered: `writeFile` straight to the target path. Rejected because a crash mid-write leaves a truncated avatar or file that reads as valid.

### Reads and deletes

- `getObject`: opens one file handle, then takes both the size (`handle.stat`) and the stream from it, so a concurrent replace cannot pair one version's size with another's bytes. A path that is not a regular file is not found. `ENOENT` and `ENOTDIR` map to `STORAGE_OBJECT_NOT_FOUND`, and anything else maps to `STORAGE_OPERATION_FAILED`. The result is `{ body, size: stat.size }`.
- `deleteObject`: `rm(path, { force: true })`, so a missing key succeeds. Empty parent directories are left in place.
- `deleteObjects`: `Promise.all` over `deleteObject`. An empty list returns immediately, as S3 already does.

### Trimmed contract

```ts
interface StorageService {
  putObject(input: PutObjectInput): Promise<void>;          // { key, body, contentType?, contentLength? }
  getObject(key: string): Promise<{ body: Readable; size: number }>;
  deleteObject(key: string): Promise<void>;
  deleteObjects(keys: string[]): Promise<void>;
}
```

`S3StorageService` drops `getObjectBuffer`, `statObject`, `objectExists`, `listObjects`, `publicUrl`, `toMetadata` and `normalizeEtag`. Its `getObject` returns `ContentLength` as `size`. The `ListObjectsV2Command`, `HeadObjectCommand` and related imports go with them. `PutObjectInput` loses `cacheControl` and `metadata`, which no caller passes.

### Consumers and panel

- `AuthService` and `MessageFilesService` inject `STORAGE_SERVICE` without `@Optional()`. `requireStorage()` and the "storage is off" branches are removed, including the `fileIds` rejection in `MessageFilesService`.
- Contracts: `runtime.storageEnabled: boolean` becomes `runtime.storageDriver: z.enum(["fs", "s3"])`. `SystemSettingsService` fills it from `AppConfigService.storageDriver`.
- Panel: `ensureFilesAvailable` and the `/files/availability-probe` call are removed. `MessageComposer` and `ThreadComposer` compute `attachmentsEnabled` as `!isEditing`. The About tab shows the driver through the existing `NDescriptions` row, with new en and tr locale strings ("Local filesystem" and "S3-compatible bucket").

## Risks / Trade-offs

- [FS volume shared by several API replicas] → An FS root on a node-local volume gives each replica its own files. The docs and the Swarm `.env.example` say that more than one replica needs `STORAGE_DRIVER=s3` or a shared volume. The stack already ships `replicas: 1`.
- [Operator upgrades with `STORAGE_ENABLED=true` and no `STORAGE_DRIVER`] → Uploads go to FS while existing objects stay in the bucket, so old files return `404`. The boot warning names the S3 variables, and the upgrade notes call out `STORAGE_DRIVER=s3` as the one required step.
- [Bind mount not writable by uid 1001] → Boot fails with an error that names `STORAGE_DIR`, the same behaviour as `PLUGINS_DIR`.
- [Disk fills up] → Writes fail with `STORAGE_OPERATION_FAILED` and the temp file is removed. Capacity monitoring is the operator's job, and the docs mention it with backups.
- [Backups] → FS objects live in the `api-data` volume next to plugins. The docs say to back up that volume together with Postgres.
- [Empty directories accumulate] → Each `users/<id>/` directory stays after an avatar delete. This is harmless and cheap, and pruning would race with concurrent writes.

## Migration Plan

1. Deploy the new image. With no storage variables, the API uses FS under `/app/data/storage` in the existing volume, so no Compose change is needed.
2. Installs that used a bucket set `STORAGE_DRIVER=s3` before or during the upgrade and can remove `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL`.
3. No database migration runs.
4. Rollback: the previous image ignores `STORAGE_DRIVER` and `STORAGE_DIR`. Objects written to FS while on the new image are not visible to an S3-only older version.

## Manual verification

- With no storage variables: upload a file in a chat composer, send it, open the image and download a PDF chip. Upload, replace and delete an avatar.
- With `STORAGE_DRIVER=s3` against the dev RustFS: repeat the same flow, and confirm that bucket objects are not readable anonymously.
- The About tab shows "Local filesystem" or "S3-compatible bucket" in both locales.
