# Tasks

## 1. Sözleşme ve bağımlılık

- [x] 1.1 `packages/contracts/src/errors/error-code.ts` içine `IMAGE_PROCESS_FAILED` ekle; `DEFAULT_STATUS_BY_CODE` için 422 ata. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 Panel `en.ts` / `tr.ts` `errors.IMAGE_PROCESS_FAILED` mesajlarını ekle. Anahtarların durduğunu doğrula.
- [x] 1.3 `@abinest/api` altına `sharp` ekle (`pnpm --filter @abinest/api add sharp` ve gerekirse `@types`). `pnpm --filter @abinest/api typecheck` sharp import'u derlenecek şekilde geçsin (henüz kullanılmasa da paket çözülsün).

## 2. Image process modülü

- [x] 2.1 `apps/api/src/image-process/image-profiles.ts` içinde `thumb` / `sm` / `md` / `lg` katalog sabitlerini (geometry, fit, webp, quality 80) tanımla. Tipleri `image-process.types.ts` içinde tut (`ImageProfileName`, `ImageVariant`). Katalog isimlerinin dört profil olduğunu typecheck ile doğrula.
- [x] 2.2 `ImageProcessService.process(buffer, profiles)` uygula: boş / unknown / duplicate → `VALIDATION_FAILED`; decode/encode fail → `IMAGE_PROCESS_FAILED` (kısmi sonuç yok); başarıda sıra korunmuş `ImageVariant[]` (`mimeType` `image/webp`, `byteSize`, `width`, `height`). EXIF `rotate`, `withoutEnlargement`, animasyonda ilk kare. `ImageProcessModule` export etsin; controller olmasın.
- [x] 2.3 `image-process.service.spec.ts`: geçerli PNG/JPEG fixture ile `["sm","lg"]` sırası ve webp çıktısı; boş liste, unknown, duplicate → `VALIDATION_FAILED`; non-image buffer → `IMAGE_PROCESS_FAILED`. `pnpm --filter @abinest/api test -- image-process.service.spec.ts` geçtiğini doğrula.

## 3. Kablo ve doğrulama

- [x] 3.1 `AppModule` `ImageProcessModule` import etsin (`STORAGE_ENABLED`'e bağlı olmasın). Files/upload hook ekleme. `pnpm --filter @abinest/api typecheck` geçtiğini doğrula.
- [x] 3.2 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/api test -- image-process.service.spec.ts` geçtiğini doğrula.
