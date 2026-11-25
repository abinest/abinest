/**
 * Injection token for the storage abstraction. Depend on this token + the
 * `StorageService` interface instead of a concrete class, so the backend
 * (MinIO, RustFS, AWS S3, ...) stays swappable.
 *
 * @example
 * constructor(@Inject(STORAGE_SERVICE) private readonly storage: StorageService) {}
 */
export const STORAGE_SERVICE = Symbol("STORAGE_SERVICE");
