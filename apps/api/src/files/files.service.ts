import { randomBytes } from "node:crypto";
import { type Readable } from "node:stream";

import {
  ErrorCode,
  FILE_ALLOWED_MIME_TYPES,
  FILE_MAX_BYTE_SIZE,
  type File as FileContract,
} from "@abinest/contracts";
import { Inject, Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { STORAGE_SERVICE } from "../storage/storage.constants";
import { type StorageService } from "../storage/storage.types";

import { toFile } from "./files.mapper";

const ALLOWED_MIME = new Set<string>(FILE_ALLOWED_MIME_TYPES);

export interface UploadedFilePart {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface FileContentResult {
  body: Readable;
  contentType: string;
  byteSize: number;
  cacheControl: string;
  contentDisposition: string;
}

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async upload(userId: string, file: UploadedFilePart | undefined): Promise<FileContract> {
    this.assertUploadPart(file);
    const part = file;

    const id = createFileId();
    const storageKey = `files/${id}`;
    const originalName = sanitizeOriginalName(part.originalname);
    const mimeType = part.mimetype;
    const byteSize = part.size;

    await this.storage.putObject({
      key: storageKey,
      body: part.buffer,
      contentType: mimeType,
      contentLength: byteSize,
    });

    try {
      const row = await this.prisma.file.create({
        data: {
          id,
          uploadedById: userId,
          originalName,
          mimeType,
          byteSize,
          storageKey,
        },
      });
      return toFile(row);
    } catch (error) {
      await this.storage.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async getMetadata(userId: string, fileId: string): Promise<FileContract> {
    const row = await this.loadOwnedFile(userId, fileId);
    return toFile(row);
  }

  async getContent(userId: string, fileId: string): Promise<FileContentResult> {
    const row = await this.loadOwnedFile(userId, fileId);
    try {
      const object = await this.storage.getObject(row.storageKey);
      return {
        body: object.body,
        contentType: row.mimeType,
        byteSize: row.byteSize,
        cacheControl: "private, no-store",
        contentDisposition: contentDispositionFor(row.mimeType, row.originalName),
      };
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.STORAGE_OBJECT_NOT_FOUND) {
        throw this.notFound();
      }
      throw error;
    }
  }

  async delete(userId: string, fileId: string): Promise<void> {
    const row = await this.loadOwnedFile(userId, fileId);
    const attachment = await this.prisma.messageAttachment.findUnique({
      where: { fileId },
      select: { id: true },
    });
    if (attachment) {
      throw new AppException(ErrorCode.FILE_IN_USE, {
        detail: "File is attached to a message.",
      });
    }
    await this.storage.deleteObject(row.storageKey).catch(() => undefined);
    await this.prisma.file.delete({ where: { id: fileId } });
  }

  private async loadOwnedFile(userId: string, fileId: string) {
    const row = await this.prisma.file.findUnique({ where: { id: fileId } });
    if (row?.uploadedById !== userId) {
      throw this.notFound();
    }
    return row;
  }

  private assertUploadPart(file: UploadedFilePart | undefined): asserts file is UploadedFilePart {
    if (!file) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "A file part is required.",
      });
    }
    if (file.size > FILE_MAX_BYTE_SIZE) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "File exceeds the maximum size of 10485760 bytes.",
      });
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "File MIME type is not allowed.",
      });
    }
  }

  private notFound(): AppException {
    return new AppException(ErrorCode.FILE_NOT_FOUND, { detail: "File not found." });
  }
}

function createFileId(): string {
  return `c${randomBytes(12).toString("hex")}`;
}

function sanitizeOriginalName(name: string): string {
  const trimmed = name.trim().replace(/[\r\n"]/g, "");
  if (trimmed.length === 0) {
    return "file";
  }
  return trimmed.slice(0, 255);
}

function contentDispositionFor(mimeType: string, originalName: string): string {
  const safeName = originalName.replace(/"/g, "");
  if (mimeType.startsWith("image/")) {
    return `inline; filename="${safeName}"`;
  }
  return `attachment; filename="${safeName}"`;
}
