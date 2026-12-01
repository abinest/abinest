import { Global, Module } from "@nestjs/common";
import { type ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";

import { AppConfigService } from "../../src/config/app-config.service";
import { validateEnv, type Env } from "../../src/config/env.schema";
import { FilesModule } from "../../src/files/files.module";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesModule } from "../../src/messages/messages.module";
import { PluginHostModule } from "../../src/plugins/plugin-host.module";
import { PrismaService } from "../../src/prisma/prisma.service";
import { StorageModule } from "../../src/storage/storage.module";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("MessagesModule", () => {
  it("does not import FilesModule or PluginHostModule", () => {
    const imports = Reflect.getMetadata("imports", MessagesModule) as unknown[] | undefined;
    expect(imports ?? []).not.toContain(FilesModule);
    expect(imports ?? []).not.toContain(PluginHostModule);
  });

  it("accepts file ids with no storage variable set", async () => {
    const values = validateEnv({
      DATABASE_URL: "postgresql://user:password@localhost:5432/dbname",
      JWT_ACCESS_SECRET: "x".repeat(32),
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
      providers: [
        MessageFilesService,
        { provide: PrismaService, useValue: {} },
        { provide: SystemSettingsService, useValue: fakeFilesSettings() },
      ],
    }).compile();

    expect(moduleRef.get(MessageFilesService).prepareFileIds(["file-1"])).toEqual(["file-1"]);
    await moduleRef.close();
  });
});
