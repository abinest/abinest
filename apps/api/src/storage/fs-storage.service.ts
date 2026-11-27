import { randomUUID } from "node:crypto";
import { constants, createWriteStream } from "node:fs";
import { access, mkdir, open, rename, rm, type FileHandle } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { ErrorCode } from "@abinest/contracts";
import { Logger, type OnModuleInit } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";

import {
  type GetObjectResult,
  type ObjectBody,
  type PutObjectInput,
  type StorageService,
} from "./storage.types";

/** Lives inside the root so the final rename stays on one filesystem. Keys cannot reach it. */
const TEMP_DIR = ".tmp";

export class FsStorageService implements StorageService, OnModuleInit {
  private readonly logger = new Logger(FsStorageService.name);
  private readonly root: string;
  private readonly tempDir: string;

  constructor(
    dir: string,
    private readonly ignoredS3Variables: string[] = [],
  ) {
    this.root = resolve(dir);
    this.tempDir = join(this.root, TEMP_DIR);
  }

  async onModuleInit(): Promise<void> {
    if (this.ignoredS3Variables.length > 0) {
      this.logger.warn(
        `${this.ignoredS3Variables.join(", ")} set but ignored: files are stored on the filesystem. Set STORAGE_DRIVER=s3 to use the bucket.`,
      );
    }
    try {
      await mkdir(this.root, { recursive: true });
      await access(this.root, constants.W_OK);
      await rm(this.tempDir, { recursive: true, force: true });
    } catch (error) {
      throw new Error(
        `STORAGE_DIR ${this.root} cannot be created or written: ${describeError(error)}`,
        { cause: error },
      );
    }
  }

  async putObject(input: PutObjectInput): Promise<void> {
    const target = this.resolveKey(input.key);
    const temp = join(this.tempDir, randomUUID());
    try {
      await mkdir(this.tempDir, { recursive: true });
      await pipeline(toStream(input.body), createWriteStream(temp));
      await mkdir(dirname(target), { recursive: true });
      await rename(temp, target);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw this.operationFailed(`put ${input.key}`, error);
    }
  }

  async getObject(key: string): Promise<GetObjectResult> {
    const path = this.resolveKey(key);
    let handle: FileHandle | undefined;
    try {
      // One handle for both, so a concurrent replace cannot pair one file's size with another's bytes.
      handle = await open(path, "r");
      const stats = await handle.stat();
      if (!stats.isFile()) {
        await handle.close();
        throw this.notFound();
      }
      return { body: handle.createReadStream(), size: stats.size };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }
      await handle?.close().catch(() => undefined);
      if (isMissing(error)) {
        throw this.notFound(error);
      }
      throw this.operationFailed(`get ${key}`, error);
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.remove(key, this.resolveKey(key));
  }

  async deleteObjects(keys: string[]): Promise<void> {
    // Resolved up front: one bad key must fail the call before anything is deleted.
    const targets = keys.map((key) => ({ key, path: this.resolveKey(key) }));
    await Promise.all(targets.map(({ key, path }) => this.remove(key, path)));
  }

  private async remove(key: string, path: string): Promise<void> {
    try {
      await rm(path, { force: true });
    } catch (error) {
      if (!isMissing(error)) {
        throw this.operationFailed(`delete ${key}`, error);
      }
    }
  }

  private resolveKey(key: string): string {
    // A leading dot covers `.`, `..` and the temp directory.
    const hasBadSegment = key
      .split("/")
      .some((segment) => segment === "" || segment.startsWith("."));
    const path = join(this.root, key);
    if (hasBadSegment || /[\\\0]/.test(key) || !path.startsWith(join(this.root, sep))) {
      throw this.operationFailed("resolve key", new Error(`rejected key ${JSON.stringify(key)}`));
    }
    return path;
  }

  private notFound(cause?: unknown): AppException {
    return new AppException(ErrorCode.STORAGE_OBJECT_NOT_FOUND, {
      detail: "The requested object does not exist.",
      cause,
    });
  }

  private operationFailed(operation: string, cause: unknown): AppException {
    this.logger.error(`Storage operation failed (${operation})`, describeError(cause));
    return new AppException(ErrorCode.STORAGE_OPERATION_FAILED, {
      detail: "The storage backend could not complete the request.",
      cause,
    });
  }
}

function toStream(body: ObjectBody): Readable {
  // Wrapped in an array: `Readable.from` would iterate a plain Uint8Array byte by byte.
  return body instanceof Readable ? body : Readable.from([body]);
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
