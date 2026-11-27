/**
 * Injection token for the storage backend. Depend on it with the `StorageService` interface,
 * never on a concrete class: the class is chosen at boot from `STORAGE_DRIVER`.
 */
export const STORAGE_SERVICE = Symbol("STORAGE_SERVICE");
