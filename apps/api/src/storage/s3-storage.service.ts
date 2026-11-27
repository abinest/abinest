import { type Readable } from "node:stream";

import { ErrorCode } from "@abinest/contracts";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Logger, type OnModuleDestroy } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type S3StorageConfig } from "../config/app-config.service";

import { type GetObjectResult, type PutObjectInput, type StorageService } from "./storage.types";

/** HTTP status returned by S3-compatible backends for a missing object. */
const NOT_FOUND_STATUS = 404;

/**
 * S3-compatible storage backend. Works unchanged against MinIO, RustFS and AWS
 * S3; endpoint + path-style addressing are what make it portable. Errors are
 * normalized to `AppException` with a shared `ErrorCode`.
 */
export class S3StorageService implements StorageService, OnModuleDestroy {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly client: S3Client;

  constructor(private readonly config: S3StorageConfig) {
    this.client = new S3Client({
      endpoint: this.config.endpoint,
      region: this.config.region,
      forcePathStyle: this.config.forcePathStyle,
      credentials: {
        accessKeyId: this.config.accessKeyId,
        secretAccessKey: this.config.secretAccessKey,
      },
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }

  async putObject(input: PutObjectInput): Promise<void> {
    await this.run(`put ${input.key}`, () =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          ContentLength: input.contentLength,
        }),
      ),
    );
  }

  async getObject(key: string): Promise<GetObjectResult> {
    const response = await this.run(`get ${key}`, () =>
      this.client.send(new GetObjectCommand({ Bucket: this.config.bucket, Key: key })),
    );

    if (!response.Body) {
      throw this.notFound();
    }

    return { body: response.Body as Readable, size: response.ContentLength ?? 0 };
  }

  async deleteObject(key: string): Promise<void> {
    await this.run(`delete ${key}`, () =>
      this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key })),
    );
  }

  async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    await this.run(`delete ${keys.length} objects`, () =>
      this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.config.bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
        }),
      ),
    );
  }

  /** Runs an S3 call, mapping not-found and transport errors to AppException. */
  private async run<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (isNotFound(error)) {
        throw this.notFound(error);
      }
      throw this.operationFailed(operation, error);
    }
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

/** Detects a missing-object error across SDK error shapes. */
function isNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const err = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    err.name === "NoSuchKey" ||
    err.name === "NotFound" ||
    err.$metadata?.httpStatusCode === NOT_FOUND_STATUS
  );
}

/** Extracts a safe, loggable message from an unknown error. */
function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
