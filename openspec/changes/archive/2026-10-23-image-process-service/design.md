# Design

## Context

`FilesService` + `StorageService` keep the original bytes; thumbnails were a non-goal (`file-upload-primitive`). There is no image library in the API. The infra pattern: a feature folder like `StorageModule` / `MailModule` + Nest DI; HTTP is not required. See proposal.md — Why.

## Goals / Non-Goals

**Goals:**

- `ImageProcessService.process(buffer, profiles)` is a synchronous transform; the named catalog is the single source.
- No dependency on `FilesService` / storage / Prisma; consumers inject it later.
- Unit tests prove the catalog, order, validation and decode failure.

**Non-Goals:**

- Controller, Bruno, upload hook, a `FileVariant` table, BullMQ, CDN, SVG, animated output.

## Decisions

### Module placement and wiring

`apps/api/src/image-process/`: `ImageProcessModule` (exports the service), `ImageProcessService`, `image-profiles.ts` (the catalog constant), `image-process.types.ts`, `*.spec.ts`. No env flag (no credential / external service). `AppModule` always imports `ImageProcessModule` — it is not tied to `STORAGE_ENABLED`.

**Alternative:** Opt-in with Storage. Rejected: the transform is meaningful without storage; an unused service is harmless.

### Library: sharp

`sharp` (libvips). Pipeline: `rotate()` (EXIF), then per-profile resize + `webp({ quality: 80 })`, `withoutEnlargement: true`. GIF/animation: the first frame by default. Pixel bomb: sharp limit defaults.

**Alternative:** `jimp` / `squoosh`. Rejected: performance and webp support.

### Surface

```typescript
process(input: Buffer, profiles: ImageProfileName[]): Promise<ImageVariant[]>
```

`ImageProfileName` = `"thumb" | "sm" | "md" | "lg"`. The catalog is feature-local; since there is no HTTP, there is no public schema in `@abinest/contracts`. `IMAGE_PROCESS_FAILED` is in contracts; default status **422** (unprocessable input). Profile list errors use the existing `VALIDATION_FAILED`.

Validation order: empty list / unknown / duplicate → `VALIDATION_FAILED` (before going to sharp). Then decode + encode; failure → `IMAGE_PROCESS_FAILED`, no partial array.

### Catalog (code constant)

| name  | geometry   | fit    | format | quality |
|-------|------------|--------|--------|---------|
| thumb | 64×64      | cover  | webp   | 80      |
| sm    | 256×256    | cover  | webp   | 80      |
| md    | 800w       | inside | webp   | 80      |
| lg    | 1600w      | inside | webp   | 80      |

### Flow

```mermaid
flowchart TD
  caller[Caller] -->|Buffer + profile names| svc[ImageProcessService]
  svc --> validate{Profile list valid?}
  validate -->|empty / unknown / duplicate| vfail[VALIDATION_FAILED]
  validate -->|ok| decode[sharp rotate + metadata]
  decode -->|not image / corrupt| pfail[IMAGE_PROCESS_FAILED]
  decode -->|ok| loop[For each profile in order]
  loop --> encode[resize + webp q80 no enlarge]
  encode -->|encode fail| pfail
  encode -->|ok| out[ImageVariant array]
  out --> caller
```

### Docker / native

sharp carries libvips in its platform binary packages. The builder already includes `python3` / `make` / `g++`. Extra apt in the runner is added only if the native load fails in CI/prod; this change's default is to add no extra package.

### Panel i18n

There is no HTTP; still, an `en.ts` / `tr.ts` key is added for `IMAGE_PROCESS_FAILED` (consistent with the other ErrorCodes).

## Risks / Trade-offs

- [Sync CPU on request path when later wired] → This change does not wire it; a queue for large images is a separate change later.
- [sharp native binary / CI] → Real sharp or a mock in Jest; an integration-style unit test with a fixture PNG is preferred (a mock loses behavior).
- [Catalog breaking change] → The names are measurements; changing them before a consumer arrives is cheap, afterwards expensive — the catalog is locked in the spec.

## Migration Plan

Code + dependency only. No migration/backfill. Rollback: remove the module + `sharp` + the error code.

## Open Questions

None.
