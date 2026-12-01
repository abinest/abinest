import { Readable } from "node:stream";

import { defaultStatusForCode, ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { FilesService, type UploadedFilePart } from "../../src/files/files.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { type StorageService } from "../../src/storage/storage.types";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function pngPart(overrides: Partial<UploadedFilePart> = {}): UploadedFilePart {
  return {
    buffer: Buffer.from("png-bytes"),
    originalname: "avatar.png",
    mimetype: "image/png",
    size: 9,
    ...overrides,
  };
}

function fileRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "file-1",
    uploadedById: "user-a",
    originalName: "avatar.png",
    mimeType: "image/png",
    byteSize: 9,
    storageKey: "files/file-1",
    createdAt,
    updatedAt,
    ...overrides,
  };
}

describe("defaultStatusForCode FILE_NOT_FOUND", () => {
  it("maps FILE_NOT_FOUND to 404 and FILE_IN_USE to 409", () => {
    expect(defaultStatusForCode(ErrorCode.FILE_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.FILE_IN_USE)).toBe(409);
  });
});

describe("FilesService", () => {
  const prisma = {
    file: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    messageAttachment: { findUnique: jest.fn() },
  };

  const storage: jest.Mocked<
    Pick<StorageService, "putObject" | "getObject" | "deleteObject" | "deleteObjects">
  > = {
    putObject: jest.fn(),
    getObject: jest.fn(),
    deleteObject: jest.fn(),
    deleteObjects: jest.fn(),
  };

  const service = new FilesService(
    prisma as unknown as PrismaService,
    storage as unknown as StorageService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    storage.putObject.mockResolvedValue(undefined);
    storage.deleteObject.mockResolvedValue(undefined);
    prisma.messageAttachment.findUnique.mockResolvedValue(null);
  });

  it("uploads a file and omits storageKey", async () => {
    prisma.file.create.mockResolvedValue(fileRow());

    const result = await service.upload("user-a", pngPart());

    expect(storage.putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: "image/png",
        contentLength: 9,
      }),
    );
    expect(prisma.file.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          uploadedById: "user-a",
          mimeType: "image/png",
        }),
      }),
    );
    expect(result.id).toBe("file-1");
    expect(result).not.toHaveProperty("storageKey");
    expect(result).not.toHaveProperty("visibility");
    expect(result).not.toHaveProperty("roomId");
  });

  async function storedMimeType(originalname: string, mimetype: string): Promise<unknown> {
    prisma.file.create.mockResolvedValue(fileRow());
    await service.upload("user-a", pngPart({ originalname, mimetype }));
    const [{ data }] = prisma.file.create.mock.lastCall as [{ data: Record<string, unknown> }];
    expect(storage.putObject).toHaveBeenLastCalledWith(
      expect.objectContaining({ contentType: data.mimeType }),
    );
    return data.mimeType;
  }

  it.each([
    ["a spoofed declared type", "photo.png", "text/html", "image/png"],
    ["an uppercase extension", "Report.PDF", "text/plain", "application/pdf"],
    ["an unknown extension", "data.qqq", "image/png", "application/octet-stream"],
    ["no extension", "README", "text/plain", "application/octet-stream"],
    ["a bare name that is also an extension", "pdf", "application/pdf", "application/octet-stream"],
    ["a trailing dot", "photo.png.", "image/png", "application/octet-stream"],
  ])("derives the stored type from the name for %s", async (_label, name, declared, expected) => {
    await expect(storedMimeType(name, declared)).resolves.toBe(expected);
  });

  it("derives the type before the stored name is cut to 255 characters", async () => {
    await expect(storedMimeType(`${"a".repeat(300)}.png`, "text/plain")).resolves.toBe("image/png");
    const [{ data }] = prisma.file.create.mock.lastCall as [{ data: { originalName: string } }];
    expect(data.originalName).toBe("a".repeat(255));
  });

  it("rejects a missing file without writing", async () => {
    await expect(service.upload("user-a", undefined)).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("deletes the object when the row insert fails", async () => {
    prisma.file.create.mockRejectedValue(new Error("db down"));

    await expect(service.upload("user-a", pngPart())).rejects.toThrow("db down");
    expect(storage.deleteObject).toHaveBeenCalled();
  });

  it("lets only the uploader read metadata and content", async () => {
    prisma.file.findUnique.mockResolvedValue(fileRow());
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("png-bytes")]),
      size: 9,
    });

    const meta = await service.getMetadata("user-a", "file-1");
    expect(meta.id).toBe("file-1");
    expect(meta).not.toHaveProperty("storageKey");

    const content = await service.getContent("user-a", "file-1");
    expect(content.cacheControl).toBe("private, no-store");

    await expect(service.getMetadata("other", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
    await expect(service.getContent("other", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
  });

  it("maps STORAGE_OBJECT_NOT_FOUND to FILE_NOT_FOUND on content", async () => {
    prisma.file.findUnique.mockResolvedValue(fileRow());
    storage.getObject.mockRejectedValue(
      new AppException(ErrorCode.STORAGE_OBJECT_NOT_FOUND, { detail: "missing" }),
    );

    await expect(service.getContent("user-a", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
  });

  it("lets only the uploader delete", async () => {
    prisma.file.findUnique.mockResolvedValue(fileRow());
    prisma.file.delete.mockResolvedValue(fileRow());

    await service.delete("user-a", "file-1");
    expect(storage.deleteObject).toHaveBeenCalledWith("files/file-1");
    expect(prisma.file.delete).toHaveBeenCalledWith({ where: { id: "file-1" } });

    await expect(service.delete("other", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
  });

  it("rejects deleting a file that is attached to a message", async () => {
    prisma.file.findUnique.mockResolvedValue(fileRow());
    prisma.messageAttachment.findUnique.mockResolvedValue({ id: "att-1" });

    await expect(service.delete("user-a", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_IN_USE,
    });
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(prisma.file.delete).not.toHaveBeenCalled();
  });
});
