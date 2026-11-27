import { type Readable } from "node:stream";

import { ErrorCode } from "@abinest/contracts";
import { Inject, Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { isUniqueViolation } from "../common/slug";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom } from "../rooms/room-access";
import { STORAGE_SERVICE } from "../storage/storage.constants";
import { type StorageService } from "../storage/storage.types";

export interface StoredFileRef {
  id: string;
  storageKey: string;
}

export interface AttachmentContentResult {
  body: Readable;
  contentType: string;
  byteSize: number;
  cacheControl: string;
  contentDisposition: string;
}

const ATTACHMENT_CACHE_CONTROL = "private, max-age=31536000, immutable";

type ClaimDb = Prisma.TransactionClient;

@Injectable()
export class MessageFilesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  prepareFileIds(fileIds: string[] | undefined): string[] {
    const ids = fileIds ?? [];
    if (ids.length === 0) {
      return [];
    }
    if (new Set(ids).size !== ids.length) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Duplicate file ids.",
      });
    }
    return ids;
  }

  async assertUnattached(tx: ClaimDb, userId: string, fileIds: string[]): Promise<void> {
    if (fileIds.length === 0) {
      return;
    }
    const rows = await tx.file.findMany({
      where: { id: { in: fileIds } },
      include: { attachments: { select: { id: true } } },
    });
    if (rows.length !== fileIds.length) {
      throw this.notFound();
    }
    for (const row of rows) {
      if (row.uploadedById !== userId || row.attachments.length > 0) {
        throw this.notFound();
      }
    }
  }

  async attach(tx: ClaimDb, messageId: string, fileIds: string[]): Promise<void> {
    if (fileIds.length === 0) {
      return;
    }
    try {
      await tx.messageAttachment.createMany({
        data: fileIds.map((fileId, position) => ({
          messageId,
          fileId,
          position,
        })),
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw this.notFound();
      }
      throw error;
    }
  }

  async openContent(
    userId: string,
    messageId: string,
    fileId: string,
  ): Promise<AttachmentContentResult> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, roomId: true },
    });
    if (!message) {
      throw this.notFound();
    }
    await loadVisibleRoom(this.prisma, userId, message.roomId);
    const join = await this.prisma.messageAttachment.findUnique({
      where: { fileId },
      include: { file: true },
    });
    if (join?.messageId !== messageId) {
      throw this.notFound();
    }
    try {
      const object = await this.storage.getObject(join.file.storageKey);
      return {
        body: object.body,
        contentType: join.file.mimeType,
        byteSize: join.file.byteSize,
        cacheControl: ATTACHMENT_CACHE_CONTROL,
        contentDisposition: contentDispositionFor(join.file.mimeType, join.file.originalName),
      };
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.STORAGE_OBJECT_NOT_FOUND) {
        throw this.notFound();
      }
      throw error;
    }
  }

  async listStoredForRoom(
    roomId: string,
    db: ClaimDb | PrismaService = this.prisma,
  ): Promise<StoredFileRef[]> {
    const rows = await db.messageAttachment.findMany({
      where: { message: { roomId } },
      select: { file: { select: { id: true, storageKey: true } } },
    });
    return rows.map((row) => row.file);
  }

  async listStoredForWorkspace(workspaceId: string): Promise<StoredFileRef[]> {
    const rows = await this.prisma.messageAttachment.findMany({
      where: { message: { room: { workspaceId } } },
      select: { file: { select: { id: true, storageKey: true } } },
    });
    return rows.map((row) => row.file);
  }

  async purgeStored(files: StoredFileRef[]): Promise<void> {
    await this.deleteStoredRows(this.prisma, files);
    await this.deleteStoredObjects(files);
  }

  async deleteStoredRows(db: ClaimDb | PrismaService, files: StoredFileRef[]): Promise<void> {
    if (files.length === 0) {
      return;
    }
    await db.file.deleteMany({
      where: { id: { in: files.map((file) => file.id) } },
    });
  }

  async deleteStoredObjects(files: StoredFileRef[]): Promise<void> {
    if (files.length === 0) {
      return;
    }
    await this.storage.deleteObjects(files.map((file) => file.storageKey)).catch(() => undefined);
  }

  private notFound(): AppException {
    return new AppException(ErrorCode.FILE_NOT_FOUND, { detail: "File not found." });
  }
}

function contentDispositionFor(mimeType: string, originalName: string): string {
  const safeName = originalName.replace(/["\r\n]/g, "");
  const kind = mimeType.startsWith("image/") ? "inline" : "attachment";
  return `${kind}; filename="${safeName}"`;
}
