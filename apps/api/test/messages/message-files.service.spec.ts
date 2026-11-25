import { Readable } from "node:stream";

import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { type StorageService } from "../../src/storage/storage.types";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");

function chatRoom() {
  return {
    id: "room-chat",
    workspaceId: "ws-1",
    name: "Dev Chat",
    slug: "dev-chat",
    kind: "CHAT" as const,
    position: 0,
    archivedAt: null,
    lastMessageSequence: 1,
    createdAt,
    updatedAt: createdAt,
    workspace: {
      projectId: "project-1",
      project: { id: "project-1", slug: "xxx" },
    },
  };
}

describe("MessageFilesService content", () => {
  const prisma = {
    message: { findUnique: jest.fn() },
    messageAttachment: { findUnique: jest.fn(), findMany: jest.fn(), createMany: jest.fn() },
    file: { findMany: jest.fn(), deleteMany: jest.fn() },
    room: { findUnique: jest.fn() },
    membership: { findUnique: jest.fn() },
    roomParticipant: { findUnique: jest.fn() },
  };
  const storage: jest.Mocked<Pick<StorageService, "getObject" | "deleteObjects">> = {
    getObject: jest.fn(),
    deleteObjects: jest.fn(),
  };
  const service = new MessageFilesService(
    prisma as unknown as PrismaService,
    storage as unknown as StorageService,
  );
  const withoutStorage = new MessageFilesService(prisma as unknown as PrismaService, undefined);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.message.findUnique.mockResolvedValue({ id: "msg-1", roomId: "room-chat" });
    prisma.room.findUnique.mockResolvedValue(chatRoom());
    prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER" });
    prisma.roomParticipant.findUnique.mockResolvedValue(null);
  });

  it("streams image bytes for a room member", async () => {
    prisma.messageAttachment.findUnique.mockResolvedValue({
      messageId: "msg-1",
      file: {
        id: "file-1",
        mimeType: "image/png",
        byteSize: 4,
        originalName: "shot.png",
        storageKey: "files/file-1",
      },
    });
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("png")]),
      metadata: { key: "files/file-1", size: 4, contentType: "image/png", metadata: {} },
    });

    const content = await service.openContent("user-b", "msg-1", "file-1");

    expect(content.contentType).toBe("image/png");
    expect(content.byteSize).toBe(4);
    expect(content.cacheControl).toBe("private, max-age=31536000, immutable");
    expect(content.contentDisposition.startsWith("inline")).toBe(true);
    expect(storage.getObject).toHaveBeenCalledWith("files/file-1");
  });

  it("downloads a PDF as an attachment", async () => {
    prisma.messageAttachment.findUnique.mockResolvedValue({
      messageId: "msg-1",
      file: {
        id: "file-2",
        mimeType: "application/pdf",
        byteSize: 9,
        originalName: "notes.pdf",
        storageKey: "files/file-2",
      },
    });
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("pdf")]),
      metadata: { key: "files/file-2", size: 9, contentType: "application/pdf", metadata: {} },
    });

    const content = await service.openContent("user-b", "msg-1", "file-2");

    expect(content.contentDisposition.startsWith("attachment")).toBe(true);
  });

  it("hides bytes from a caller who cannot see the room", async () => {
    prisma.membership.findUnique.mockResolvedValue(null);

    await expect(service.openContent("stranger", "msg-1", "file-1")).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
    expect(storage.getObject).not.toHaveBeenCalled();
  });

  it("returns FILE_NOT_FOUND when the file is not attached to the message", async () => {
    prisma.messageAttachment.findUnique.mockResolvedValue(null);

    await expect(service.openContent("user-b", "msg-1", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });

    prisma.messageAttachment.findUnique.mockResolvedValue({
      messageId: "other-msg",
      file: {
        id: "file-1",
        mimeType: "image/png",
        byteSize: 1,
        originalName: "a.png",
        storageKey: "files/file-1",
      },
    });
    await expect(service.openContent("user-b", "msg-1", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
  });

  it("returns NOT_FOUND when storage is disabled", async () => {
    await expect(withoutStorage.openContent("user-b", "msg-1", "file-1")).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });
    expect(prisma.message.findUnique).not.toHaveBeenCalled();
  });

  it("maps a missing object to FILE_NOT_FOUND", async () => {
    prisma.messageAttachment.findUnique.mockResolvedValue({
      messageId: "msg-1",
      file: {
        id: "file-1",
        mimeType: "image/png",
        byteSize: 1,
        originalName: "a.png",
        storageKey: "files/file-1",
      },
    });
    storage.getObject.mockRejectedValue(
      new AppException(ErrorCode.STORAGE_OBJECT_NOT_FOUND, { detail: "missing" }),
    );

    await expect(service.openContent("user-b", "msg-1", "file-1")).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });
  });
});
