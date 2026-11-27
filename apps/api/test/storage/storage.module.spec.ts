import { Global, Module } from "@nestjs/common";
import { type ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";

import { AppConfigService } from "../../src/config/app-config.service";
import { validateEnv, type Env } from "../../src/config/env.schema";
import { FsStorageService } from "../../src/storage/fs-storage.service";
import { S3StorageService } from "../../src/storage/s3-storage.service";
import { STORAGE_SERVICE } from "../../src/storage/storage.constants";
import { StorageModule } from "../../src/storage/storage.module";

describe("StorageModule", () => {
  async function resolveStorage(env: Record<string, string>): Promise<unknown> {
    const values = validateEnv({
      DATABASE_URL: "postgresql://user:password@localhost:5432/dbname",
      JWT_ACCESS_SECRET: "x".repeat(32),
      ...env,
    });
    const config = new AppConfigService({
      get: (key: keyof Env) => values[key],
    } as unknown as ConfigService<Env, true>);

    @Global()
    @Module({
      providers: [{ provide: AppConfigService, useValue: config }],
      exports: [AppConfigService],
    })
    class TestConfigModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [TestConfigModule, StorageModule],
    }).compile();
    const storage: unknown = moduleRef.get(STORAGE_SERVICE);
    await moduleRef.close();
    return storage;
  }

  it("binds the filesystem backend by default", async () => {
    await expect(resolveStorage({})).resolves.toBeInstanceOf(FsStorageService);
  });

  it("binds the S3 backend when STORAGE_DRIVER=s3", async () => {
    await expect(
      resolveStorage({
        STORAGE_DRIVER: "s3",
        STORAGE_ENDPOINT: "http://localhost:9000",
        STORAGE_ACCESS_KEY_ID: "access",
        STORAGE_SECRET_ACCESS_KEY: "secret",
        STORAGE_BUCKET: "uploads",
      }),
    ).resolves.toBeInstanceOf(S3StorageService);
  });
});
