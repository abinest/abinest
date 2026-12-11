import { Readable } from "node:stream";

import { type AuthUser } from "@abinest/contracts";
import { type CanActivate, type ExecutionContext, type INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { AuthAvatarController } from "../../src/auth/auth-avatar.controller";
import { AuthService } from "../../src/auth/auth.service";
import { EmailCodeService } from "../../src/auth/email-code.service";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { SessionService } from "../../src/auth/session.service";
import { FilesController } from "../../src/files/files.controller";
import { FilesService } from "../../src/files/files.service";
import { ImageProcessService } from "../../src/image-process/image-process.service";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesController } from "../../src/messages/messages.controller";
import { MessagesService } from "../../src/messages/messages.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { STORAGE_SERVICE } from "../../src/storage/storage.constants";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { UsersAvatarController } from "../../src/users/users-avatar.controller";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const caller: AuthUser = { userId: "user-a", email: "ada@example.com", role: "USER" };
const BYTES = "<script>alert(1)</script>";
const createdAt = new Date("2026-01-02T00:00:00.000Z");

class SignedInGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<{ user: AuthUser }>().user = caller;
    return true;
  }
}

const stored = { mimeType: "image/png", originalName: "file.png" };

function fileRow() {
  return {
    id: "file-1",
    uploadedById: caller.userId,
    byteSize: BYTES.length,
    storageKey: "files/file-1",
    createdAt,
    ...stored,
  };
}

const prisma = {
  file: { findUnique: async () => fileRow() },
  messageAttachment: {
    findUnique: async () => ({ messageId: "msg-1", file: fileRow() }),
  },
  message: { findUnique: async () => ({ id: "msg-1", roomId: "room-1", sequence: 1 }) },
  room: {
    findUnique: async () => ({
      id: "room-1",
      kind: "CHAT",
      workspace: { projectId: "project-1", project: { id: "project-1", slug: "xxx" } },
    }),
  },
  membership: { findUnique: async () => ({ role: "MEMBER" }) },
  roomParticipant: { findUnique: async () => null },
  user: { findUnique: async () => ({ id: caller.userId, avatarUpdatedAt: createdAt }) },
};

const storage = {
  getObject: async () => ({ body: Readable.from([Buffer.from(BYTES)]), size: BYTES.length }),
};

describe("stored byte responses", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        FilesController,
        MessagesController,
        AuthAvatarController,
        UsersAvatarController,
      ],
      providers: [
        { provide: APP_GUARD, useClass: SignedInGuard },
        { provide: PrismaService, useValue: prisma },
        { provide: STORAGE_SERVICE, useValue: storage },
        { provide: MessagesService, useValue: {} },
        { provide: SessionService, useValue: {} },
        { provide: ImageProcessService, useValue: {} },
        { provide: SystemSettingsService, useValue: fakeFilesSettings() },
        FilesService,
        MessageFilesService,
        AuthService,
        PasswordHasher,
        { provide: AuthThrottle, useValue: {} },
        { provide: EmailCodeService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function get(path: string) {
    return request(app.getHttpServer() as never).get(path);
  }

  const contentRoutes = ["/files/file-1/content", "/messages/msg-1/files/file-1/content"];
  const avatarRoutes = ["/auth/me/avatar?size=sm", "/users/user-b/avatar?size=thumb"];

  describe.each(contentRoutes)("%s", (path) => {
    it.each([
      ["image/png", "a.png", "inline", "image/png"],
      ["image/jpeg", "a.jpg", "inline", "image/jpeg"],
      ["image/gif", "a.gif", "inline", "image/gif"],
      ["image/webp", "a.webp", "inline", "image/webp"],
      ["image/svg+xml", "a.svg", "attachment", "image/svg+xml"],
      ["application/pdf", "a.pdf", "attachment", "application/pdf"],
      ["text/html", "a.html", "attachment", "text/plain"],
      ["application/xhtml+xml", "a.xhtml", "attachment", "text/plain"],
      ["text/javascript", "a.js", "attachment", "text/plain"],
      ["application/javascript", "b.js", "attachment", "text/plain"],
      ["application/ecmascript", "a.ecma", "attachment", "text/plain"],
    ])("serves %s safely", async (mimeType, originalName, disposition, served) => {
      Object.assign(stored, { mimeType, originalName });

      const res = await get(path).responseType("blob");

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe(served);
      expect(res.headers["content-disposition"]).toBe(`${disposition}; filename="${originalName}"`);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["content-length"]).toBe(String(BYTES.length));
      expect(res.body).toEqual(Buffer.from(BYTES));
    });

    it("keeps quotes and line breaks out of the filename", async () => {
      Object.assign(stored, { mimeType: "application/pdf", originalName: 'a"\r\nb.pdf' });

      const res = await get(path).responseType("blob");

      expect(res.headers["content-disposition"]).toBe('attachment; filename="ab.pdf"');
    });
  });

  it.each(avatarRoutes)("sends nosniff and no disposition on %s", async (path) => {
    const res = await get(path).responseType("blob");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-disposition"]).toBeUndefined();
    expect(res.headers.etag).toBe(`"${createdAt.toISOString()}"`);
  });

  it("keeps the stored type in metadata", async () => {
    Object.assign(stored, { mimeType: "text/html", originalName: "page.html" });

    const res = await get("/files/file-1");

    expect(res.body).toMatchObject({ mimeType: "text/html" });
  });
});
