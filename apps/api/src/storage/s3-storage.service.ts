import { type Readable } from "node:stream";

import { ErrorCode } from "@abinest/contracts";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService, type StorageConfig } from "../config/app-config.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import {
  type GetObjectResult,
  type ListObjectsInput,
  type ListObjectsResult,
  type ObjectMetadata,
  type PresignedDownloadInput,
  type PresignedUploadInput,
  type PresignedUrl,
  type PutObjectInput,
  type StorageService,
  type StoredObject,
} from "./storage.types";

/** HTTP status returned by S3-compatible backends for a missing object. */
const NOT_FOUND_STATUS = 404;

/**
 * S3-compatible storage backend. Works unchanged against MinIO, RustFS and AWS
 * S3; endpoint + path-style addressing are what make it portable. Errors are
 * normalized to `AppException` with a shared `ErrorCode`.
 */
@Injectable()
export class S3StorageService implements StorageService, OnModuleDestroy {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly config: StorageConfig;
  private readonly client: S3Client;

  constructor(
    appConfig: AppConfigService,
    private readonly settings: SystemSettingsService,
  ) {
    this.config = appConfig.storage;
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

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const response = await this.run(`put ${input.key}`, () =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          ContentLength: input.contentLength,
          CacheControl: input.cacheControl,
          Metadata: input.metadata,
        }),
      ),
    );

    return {
      key: input.key,
      etag: normalizeEtag(response.ETag),
      versionId: response.VersionId,
    };
  }

  async getObject(key: string): Promise<GetObjectResult> {
    const response = await this.run(`get ${key}`, () =>
      this.client.send(new GetObjectCommand({ Bucket: this.config.bucket, Key: key })),
    );

    if (!response.Body) {
      throw this.notFound();
    }

    return {
      body: response.Body as Readable,
      metadata: this.toMetadata(key, response),
    };
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const { body } = await this.getObject(key);
    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  }

  async statObject(key: string): Promise<ObjectMetadata> {
    const response = await this.run(`stat ${key}`, () =>
      this.client.send(new HeadObjectCommand({ Bucket: this.config.bucket, Key: key })),
    );
    return this.toMetadata(key, response);
  }

  async objectExists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }));
      return true;
    } catch (error) {
      if (isNotFound(error)) {
        return false;
      }
      throw this.operationFailed(`exists ${key}`, error);
    }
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

  async listObjects(input: ListObjectsInput = {}): Promise<ListObjectsResult> {
    const response = await this.run("list objects", () =>
      this.client.send(
        new ListObjectsV2Command({
          Bucket: this.config.bucket,
          Prefix: input.prefix,
          MaxKeys: input.limit,
          ContinuationToken: input.cursor,
        }),
      ),
    );

    const objects = (response.Contents ?? []).map((item) => ({
      key: item.Key ?? "",
      size: item.Size ?? 0,
      etag: normalizeEtag(item.ETag),
      lastModified: item.LastModified,
    }));

    return {
      objects,
      nextCursor: response.NextContinuationToken,
      hasMore: response.IsTruncated ?? false,
    };
  }

  async createPresignedUploadUrl(input: PresignedUploadInput): Promise<PresignedUrl> {
    const expiresIn = input.expiresInSeconds ?? this.settings.get("storage").presignExpiresSeconds;
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ContentType: input.contentType,
    });
    return this.presign(command, expiresIn, `presign upload ${input.key}`);
  }

  async createPresignedDownloadUrl(input: PresignedDownloadInput): Promise<PresignedUrl> {
    const expiresIn = input.expiresInSeconds ?? this.settings.get("storage").presignExpiresSeconds;
    const command = new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ResponseContentDisposition: input.downloadFilename
        ? `attachment; filename="${input.downloadFilename}"`
        : undefined,
    });
    return this.presign(command, expiresIn, `presign download ${input.key}`);
  }

  publicUrl(key: string): string | undefined {
    if (!this.config.publicUrl) {
      return undefined;
    }
    const base = this.config.publicUrl.replace(/\/+$/, "");
    const path = key.split("/").map(encodeURIComponent).join("/");
    return `${base}/${path}`;
  }

  private async presign(
    command: GetObjectCommand | PutObjectCommand,
    expiresIn: number,
    operation: string,
  ): Promise<PresignedUrl> {
    try {
      const url = await getSignedUrl(this.client, command, { expiresIn });
      return { url, expiresAt: new Date(Date.now() + expiresIn * 1000) };
    } catch (error) {
      throw this.operationFailed(operation, error);
    }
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

  private toMetadata(
    key: string,
    response: GetObjectCommandOutput | HeadObjectCommandOutput,
  ): ObjectMetadata {
    return {
      key,
      size: response.ContentLength ?? 0,
      contentType: response.ContentType,
      etag: normalizeEtag(response.ETag),
      lastModified: response.LastModified,
      cacheControl: response.CacheControl,
      metadata: response.Metadata ?? {},
    };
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

/** S3 wraps ETags in quotes; strip them for a clean comparable value. */
function normalizeEtag(etag: string | undefined): string | undefined {
  return etag?.replace(/^"|"$/g, "");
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
