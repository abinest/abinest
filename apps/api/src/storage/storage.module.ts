import { Global, Module } from "@nestjs/common";

import { S3StorageService } from "./s3-storage.service";
import { STORAGE_SERVICE } from "./storage.constants";

/**
 * Exposes the storage backend app-wide behind the `STORAGE_SERVICE` token.
 * Swap the backend by binding a different implementation to the same token —
 * consumers depend on the `StorageService` interface, not the concrete class.
 */
@Global()
@Module({
  providers: [{ provide: STORAGE_SERVICE, useClass: S3StorageService }],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
