import { Readable } from "node:stream";

import { defaultStatusForCode, ErrorCode, FILE_MAX_BYTE_SIZE } from "@abinest/contracts";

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
    storage.putObject.mockResolvedValue({ key: "files/x" });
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

  it("rejects oversize and disallowed mime without writing", async () => {
    await expect(
      service.upload("user-a", pngPart({ size: FILE_MAX_BYTE_SIZE + 1 })),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    await expect(
      service.upload("user-a", pngPart({ mimetype: "application/x-executable" })),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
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
      metadata: { key: "files/file-1", size: 9, contentType: "image/png", metadata: {} },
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
