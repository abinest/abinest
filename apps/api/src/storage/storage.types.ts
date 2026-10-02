import { type Readable } from "node:stream";

/** Object payload accepted when writing to storage. */
export type ObjectBody = Buffer | Uint8Array | string | Readable;

export interface PutObjectInput {
  /** Object key (path within the bucket), e.g. `users/123/avatar.png`. */
  key: string;
  body: ObjectBody;
  /** MIME type; strongly recommended so downloads serve the right content type. */
  contentType?: string;
  /** Byte length; required by some backends when `body` is a stream. */
  contentLength?: number;
  /** Cache-Control header stored alongside the object. */
  cacheControl?: string;
  /** Arbitrary user metadata (stored as `x-amz-meta-*`). */
  metadata?: Record<string, string>;
}

/** Result of a successful write. */
export interface StoredObject {
  key: string;
  etag?: string;
  versionId?: string;
}

/** Object attributes without its body. */
export interface ObjectMetadata {
  key: string;
  size: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
  cacheControl?: string;
  metadata: Record<string, string>;
}

/** Object body plus its attributes, returned when reading. */
export interface GetObjectResult {
  body: Readable;
  metadata: ObjectMetadata;
}

export interface ListObjectsInput {
  /** Restrict results to keys under this prefix. */
  prefix?: string;
  /** Max keys per page. */
  limit?: number;
  /** Opaque continuation token from a previous page (`nextCursor`). */
  cursor?: string;
}

export interface ListedObject {
  key: string;
  size: number;
  etag?: string;
  lastModified?: Date;
}

/** Cursor-paginated listing, mirroring the API pagination envelope. */
export interface ListObjectsResult {
  objects: ListedObject[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface PresignedUploadInput {
  key: string;
  contentType?: string;
  /** Overrides the configured default lifetime. */
  expiresInSeconds?: number;
}

export interface PresignedDownloadInput {
  key: string;
  expiresInSeconds?: number;
  /** Forces a download with this filename (sets `Content-Disposition`). */
  downloadFilename?: string;
}

export interface PresignedUrl {
  url: string;
  /** Absolute expiry time of the signed URL. */
  expiresAt: Date;
}

/**
 * Backend-agnostic storage contract. Implemented today by `S3StorageService`
 * against any S3-compatible backend (MinIO / RustFS / AWS S3). Consumers inject
 * the `STORAGE_SERVICE` token typed as this interface — never the concrete class.
 */
export interface StorageService {
  /** Uploads (or overwrites) an object. */
  putObject(input: PutObjectInput): Promise<StoredObject>;

  /** Streams an object together with its metadata. */
  getObject(key: string): Promise<GetObjectResult>;

  /** Reads a whole object into memory. Prefer `getObject` for large files. */
  getObjectBuffer(key: string): Promise<Buffer>;

  /** Fetches object attributes without downloading its body. */
  statObject(key: string): Promise<ObjectMetadata>;

  /** Returns whether an object exists. */
  objectExists(key: string): Promise<boolean>;

  /** Deletes an object. Succeeds even if the key does not exist (idempotent). */
  deleteObject(key: string): Promise<void>;

  /** Deletes many objects in a single request. */
  deleteObjects(keys: string[]): Promise<void>;

  /** Lists objects under a prefix, cursor-paginated. */
  listObjects(input?: ListObjectsInput): Promise<ListObjectsResult>;

  /** Creates a presigned URL a client can PUT to directly. */
  createPresignedUploadUrl(input: PresignedUploadInput): Promise<PresignedUrl>;

  /** Creates a presigned URL a client can GET from directly. */
  createPresignedDownloadUrl(input: PresignedDownloadInput): Promise<PresignedUrl>;

  /**
   * Builds a direct public URL for a key when a public/CDN base is configured;
   * returns `undefined` for private buckets (use a presigned URL instead).
   */
  publicUrl(key: string): string | undefined;
}
