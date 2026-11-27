import { Global, Module } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

import { FsStorageService } from "./fs-storage.service";
import { S3StorageService } from "./s3-storage.service";
import { STORAGE_SERVICE } from "./storage.constants";
import { type StorageService } from "./storage.types";

function createStorage(config: AppConfigService): StorageService {
  const storage = config.storage;
  return storage.driver === "s3"
    ? new S3StorageService(storage)
    : new FsStorageService(storage.dir, config.setS3VariableNames);
}

@Global()
@Module({
  providers: [{ provide: STORAGE_SERVICE, useFactory: createStorage, inject: [AppConfigService] }],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
