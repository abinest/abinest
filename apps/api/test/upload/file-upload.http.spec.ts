import { type AuthUser, ErrorCode, UPLOAD_PRESETS } from "@abinest/contracts";
import {
  type CanActivate,
  type ExecutionContext,
  Global,
  type INestApplication,
  Module,
  VersioningType,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { AppModule } from "../../src/app.module";
import { AuthAvatarController } from "../../src/auth/auth-avatar.controller";
import { AuthService } from "../../src/auth/auth.service";
import { EmailCodeService } from "../../src/auth/email-code.service";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { FilesModule } from "../../src/files/files.module";
import { ImageProcessService } from "../../src/image-process/image-process.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { STORAGE_SERVICE } from "../../src/storage/storage.constants";
import { SystemSettingsModule } from "../../src/system-settings/system-settings.module";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { UploadModule } from "../../src/upload/upload.module";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const MIB = 1_048_576;
const DEFAULT_LIMIT = 10 * MIB;

const admin: AuthUser = { userId: "admin-1", email: "admin@example.com", role: "ADMIN" };

class SignedInGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<{ user: AuthUser }>().user = admin;
    return true;
  }
}

const userRow = {
  id: admin.userId,
  email: admin.email,
  name: "Admin",
  role: "ADMIN",
  emailVerified: true,
  passwordChangedAt: new Date(),
  avatarUpdatedAt: null,
  availability: "AVAILABLE",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const prisma = {
  systemSetting: { findMany: async () => [], upsert: async () => ({}) },
  file: {
    create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
    })),
  },
  user: { update: jest.fn(async () => userRow) },
};
const storage = { putObject: jest.fn(async () => undefined), deleteObject: jest.fn() };
const imageProcess = {
  process: jest.fn(async () =>
    ["thumb", "sm"].map((name) => ({ name, buffer: Buffer.from(name), byteSize: name.length })),
  ),
};

@Global()
@Module({
  providers: [
    { provide: AppConfigService, useValue: { deriveKey: mockDeriveKey("x".repeat(32)) } },
    { provide: PrismaService, useValue: prisma },
    { provide: STORAGE_SERVICE, useValue: storage },
  ],
  exports: [AppConfigService, PrismaService, STORAGE_SERVICE],
})
class TestInfraModule {}

interface Part {
  name: string;
  type?: string;
  size?: number;
}

describe("upload rules over HTTP", () => {
  let app: INestApplication;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      imports: [
        EventEmitterModule.forRoot(),
        TestInfraModule,
        SystemSettingsModule,
        UploadModule,
        FilesModule,
      ],
      controllers: [AuthAvatarController],
      providers: [
        { provide: APP_GUARD, useClass: SignedInGuard },
        { provide: SessionService, useValue: {} },
        { provide: ImageProcessService, useValue: imageProcess },
        AuthService,
        PasswordHasher,
        { provide: AuthThrottle, useValue: {} },
        { provide: EmailCodeService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  function send(path: string, { name, type = "application/octet-stream", size = 4 }: Part) {
    return request(app.getHttpServer() as never)
      .post(path)
      .attach("file", Buffer.alloc(size), { filename: name, contentType: type });
  }

  const upload = (part: Part) => send("/api/v1/files", part);
  const uploadAvatar = (part: Part) => send("/api/v1/auth/me/avatar", part);

  async function setFiles(patch: Record<string, unknown>): Promise<void> {
    await app.get(SystemSettingsService).patch("files", patch, admin);
  }

  function expectNothingStored(): void {
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(prisma.file.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(imageProcess.process).not.toHaveBeenCalled();
  }

  async function expectRejected(pending: request.Test, code: ErrorCode): Promise<void> {
    const res = await pending;
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code, status: 422 });
    expectNothingStored();
  }

  it("is registered in the application module", () => {
    expect(Reflect.getMetadata("imports", AppModule)).toContain(UploadModule);
  });

  describe("default admin settings", () => {
    it.each<Part>([
      { name: "tool.exe", type: "application/x-executable" },
      { name: "page.html", type: "text/html" },
      { name: "README" },
    ])("accepts $name", async (part) => {
      expect((await upload(part)).status).toBe(201);
    });

    it("accepts a file of exactly 10 MiB", async () => {
      const res = await upload({ name: "big.bin", size: DEFAULT_LIMIT });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ byteSize: DEFAULT_LIMIT });
    });

    it("rejects one byte over with FILE_TOO_LARGE", async () => {
      const res = await upload({ name: "big.bin", size: DEFAULT_LIMIT + 1 });

      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({
        code: ErrorCode.FILE_TOO_LARGE,
        detail: "File exceeds the maximum upload size.",
      });
      expectNothingStored();
    });

    it("rejects a request without a file", async () => {
      await expectRejected(
        request(app.getHttpServer() as never).post("/api/v1/files"),
        ErrorCode.VALIDATION_FAILED,
      );
    });

    it("rejects a multipart request without a file part", async () => {
      await expectRejected(
        request(app.getHttpServer() as never)
          .post("/api/v1/files")
          .field("note", "x"),
        ErrorCode.VALIDATION_FAILED,
      );
    });
  });

  describe("changed admin settings", () => {
    it("applies a lowered size to the next upload", async () => {
      expect((await upload({ name: "a.bin", size: 2 * MIB })).status).toBe(201);
      await setFiles({ maxByteSize: MIB });
      jest.clearAllMocks();

      await expectRejected(upload({ name: "a.bin", size: 2 * MIB }), ErrorCode.FILE_TOO_LARGE);
      expect((await upload({ name: "a.bin", size: MIB })).status).toBe(201);
    });

    it("applies a raised size to the next upload", async () => {
      await setFiles({ maxByteSize: 11 * MIB });

      expect((await upload({ name: "a.bin", size: 11 * MIB })).status).toBe(201);
    });

    it("applies a list, and its removal, to the next upload", async () => {
      await setFiles({ allowedExtensions: ["pdf"] });
      await expectRejected(upload({ name: "setup.exe" }), ErrorCode.FILE_TYPE_NOT_ALLOWED);

      await setFiles({ allowedExtensions: null });
      expect((await upload({ name: "setup.exe" })).status).toBe(201);
    });

    it.each([
      ["another case", ["pdf"], "Report.PDF"],
      ["only the last extension", ["gz"], "backup.tar.gz"],
    ])("accepts a listed extension in %s", async (_label, allowedExtensions, name) => {
      await setFiles({ allowedExtensions });

      expect((await upload({ name })).status).toBe(201);
    });

    it.each([
      ["an unlisted extension with a matching MIME type", ["txt"], "app.log", "text/plain"],
      ["an earlier extension", ["tar"], "backup.tar.gz", "application/gzip"],
      ["no extension", ["pdf"], "README", "application/pdf"],
    ])("rejects %s", async (_label, allowedExtensions, name, type) => {
      await setFiles({ allowedExtensions });

      await expectRejected(upload({ name, type }), ErrorCode.FILE_TYPE_NOT_ALLOWED);
    });
  });

  describe("image preset", () => {
    const { maxByteSize } = UPLOAD_PRESETS.image;
    const png = { name: "me.png", type: "image/png" };

    it("ignores a lower admin size and a list without images", async () => {
      await setFiles({ maxByteSize: MIB, allowedExtensions: ["pdf"] });

      expect((await uploadAvatar({ ...png, size: 3 * MIB })).status).toBe(201);
    });

    it("accepts exactly the preset size", async () => {
      expect((await uploadAvatar({ ...png, size: maxByteSize })).status).toBe(201);
    });

    it("keeps its own size when the admin allows more", async () => {
      await setFiles({ maxByteSize: 50 * MIB });

      await expectRejected(
        uploadAvatar({ ...png, size: maxByteSize + 1 }),
        ErrorCode.FILE_TOO_LARGE,
      );
    });

    it("rejects a type outside the preset", async () => {
      await expectRejected(
        uploadAvatar({ name: "cv.pdf", type: "application/pdf" }),
        ErrorCode.FILE_TYPE_NOT_ALLOWED,
      );
    });

    it("rejects a request without a file", async () => {
      await expectRejected(
        request(app.getHttpServer() as never).post("/api/v1/auth/me/avatar"),
        ErrorCode.VALIDATION_FAILED,
      );
    });
  });
});
