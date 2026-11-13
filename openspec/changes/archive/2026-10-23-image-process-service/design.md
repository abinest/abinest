# Design

## Context

`FilesService` + `StorageService` orijinal baytları tutar; thumbnail non-goal idi (`file-upload-primitive`). API'de image kütüphanesi yok. Infra kalıbı: `StorageModule` / `MailModule` gibi feature klasörü + Nest DI; HTTP zorunlu değil. Bkz. proposal.md — Why.

## Goals / Non-Goals

**Goals:**

- `ImageProcessService.process(buffer, profiles)` senkron transform; named katalog tek kaynak.
- `FilesService` / storage / Prisma'ya bağımlılık yok; tüketiciler sonra inject eder.
- Birim testleriyle katalog, sıra, validation ve decode fail kanıtlanır.

**Non-Goals:**

- Controller, Bruno, upload hook, `FileVariant` tablosu, BullMQ, CDN, SVG, animated output.

## Decisions

### Modül yerleşimi ve wiring

`apps/api/src/image-process/`: `ImageProcessModule` (exports service), `ImageProcessService`, `image-profiles.ts` (katalog sabiti), `image-process.types.ts`, `*.spec.ts`. Env flag yok (credential / dış servis yok). `AppModule` her zaman `ImageProcessModule` import eder — `STORAGE_ENABLED`'e bağlanmaz.

**Alternatif:** Storage ile opt-in. Reddedildi: transform storage'sız anlamlı; unused servis zararsız.

### Kütüphane: sharp

`sharp` (libvips). Pipeline: `rotate()` (EXIF), sonra profil başına resize + `webp({ quality: 80 })`, `withoutEnlargement: true`. GIF/animasyon: varsayılan ilk kare. Pixel bomb: sharp limit defaults.

**Alternatif:** `jimp` / `squoosh`. Reddedildi: performans ve webp desteği.

### Yüzey

```typescript
process(input: Buffer, profiles: ImageProfileName[]): Promise<ImageVariant[]>
```

`ImageProfileName` = `"thumb" | "sm" | "md" | "lg"`. Katalog feature-local; HTTP olmadığı için `@abinest/contracts`'a public schema yok. `IMAGE_PROCESS_FAILED` contracts'ta; default status **422** (işlenemeyen girdi). Profil listesi hataları mevcut `VALIDATION_FAILED`.

Doğrulama sırası: boş liste / unknown / duplicate → `VALIDATION_FAILED` (sharp'a gitmeden). Sonra decode + encode; fail → `IMAGE_PROCESS_FAILED`, kısmi dizi yok.

### Katalog (kod sabiti)

| name  | geometry   | fit    | format | quality |
|-------|------------|--------|--------|---------|
| thumb | 64×64      | cover  | webp   | 80      |
| sm    | 256×256    | cover  | webp   | 80      |
| md    | 800w       | inside | webp   | 80      |
| lg    | 1600w      | inside | webp   | 80      |

### Akış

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

sharp platform binary paketleriyle libvips taşır. Builder zaten `python3` / `make` / `g++` içerir. Runner'da ek apt yalnız CI/prod'da native load fail olursa eklenir; bu change varsayılanı ekstra paket eklememek.

### Panel i18n

HTTP yok; yine de `IMAGE_PROCESS_FAILED` için `en.ts` / `tr.ts` anahtarı eklenir (diğer ErrorCode'larla tutarlı).

## Risks / Trade-offs

- [Sync CPU on request path when later wired] → Bu change bağlanmaz; ileride büyük görsellerde queue ayrı change.
- [sharp native binary / CI] → Jest'te gerçek sharp veya mock; fixture PNG ile integration-style unit test tercih (mock davranış kaybettirir).
- [Katalog breaking change] → İsimler ölçü; tüketici gelmeden önce değiştirmek ucuz, sonra pahalı — katalog spec'te kilitli.

## Migration Plan

Yalnız kod + dependency. Migration/backfill yok. Geri alma: modül + `sharp` + error code kaldırılır.

## Open Questions

Yok.
