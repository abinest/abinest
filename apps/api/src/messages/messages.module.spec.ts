import { ErrorCode } from "@abinest/contracts";
import { Test } from "@nestjs/testing";

import { FilesModule } from "../files/files.module";
import { PluginHostModule } from "../plugins/plugin-host.module";
import { PrismaService } from "../prisma/prisma.service";

import { MessageFilesService } from "./message-files.service";
import { MessagesModule } from "./messages.module";

describe("MessagesModule", () => {
  it("boots without FilesModule or a storage provider", async () => {
    const imports = Reflect.getMetadata("imports", MessagesModule) as unknown[] | undefined;
    expect(imports ?? []).not.toContain(FilesModule);
    expect(imports ?? []).not.toContain(PluginHostModule);

    const moduleRef = await Test.createTestingModule({
      providers: [MessageFilesService, { provide: PrismaService, useValue: {} }],
    }).compile();

    const files = moduleRef.get(MessageFilesService);
    expect(files).toBeInstanceOf(MessageFilesService);
    await expect(files.openContent("user", "message", "file")).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });
  });
});
