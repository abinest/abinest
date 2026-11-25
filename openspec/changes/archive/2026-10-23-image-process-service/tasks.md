# Tasks

## 1. Contract and dependency

- [x] 1.1 Add `IMAGE_PROCESS_FAILED` to `packages/contracts/src/errors/error-code.ts`; assign 422 in `DEFAULT_STATUS_BY_CODE`. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Add the panel `en.ts` / `tr.ts` `errors.IMAGE_PROCESS_FAILED` messages. Verify that the keys exist.
- [x] 1.3 Add `sharp` under `@abinest/api` (`pnpm --filter @abinest/api add sharp` and `@types` if needed). `pnpm --filter @abinest/api typecheck` should pass such that the sharp import compiles (the package should resolve even though it is not used yet).

## 2. Image process module

- [x] 2.1 In `apps/api/src/image-process/image-profiles.ts`, define the `thumb` / `sm` / `md` / `lg` catalog constants (geometry, fit, webp, quality 80). Keep the types in `image-process.types.ts` (`ImageProfileName`, `ImageVariant`). Verify with typecheck that the catalog names are the four profiles.
- [x] 2.2 Implement `ImageProcessService.process(buffer, profiles)`: empty / unknown / duplicate → `VALIDATION_FAILED`; decode/encode failure → `IMAGE_PROCESS_FAILED` (no partial result); on success an order-preserving `ImageVariant[]` (`mimeType` `image/webp`, `byteSize`, `width`, `height`). EXIF `rotate`, `withoutEnlargement`, first frame for animation. `ImageProcessModule` should export it; there should be no controller.
- [x] 2.3 `image-process.service.spec.ts`: with a valid PNG/JPEG fixture, the `["sm","lg"]` order and webp output; empty list, unknown, duplicate → `VALIDATION_FAILED`; non-image buffer → `IMAGE_PROCESS_FAILED`. Verify that `pnpm --filter @abinest/api test -- image-process.service.spec.ts` passes.

## 3. Wiring and verification

- [x] 3.1 `AppModule` should import `ImageProcessModule` (not tied to `STORAGE_ENABLED`). Do not add a Files/upload hook. Verify that `pnpm --filter @abinest/api typecheck` passes.
- [x] 3.2 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/api test -- image-process.service.spec.ts` pass.
