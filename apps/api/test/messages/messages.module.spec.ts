import { ErrorCode } from "@abinest/contracts";
import { Test } from "@nestjs/testing";

import { FilesModule } from "../../src/files/files.module";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesModule } from "../../src/messages/messages.module";
import { PluginHostModule } from "../../src/plugins/plugin-host.module";
import { PrismaService } from "../../src/prisma/prisma.service";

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
