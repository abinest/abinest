import { type Readable } from "node:stream";

export type ObjectBody = Buffer | Uint8Array | string | Readable;

export interface PutObjectInput {
  /** `/`-separated, e.g. `users/123/avatar.png`. */
  key: string;
  body: ObjectBody;
  contentType?: string;
  /** S3 needs it when `body` is a stream. */
  contentLength?: number;
}

export interface GetObjectResult {
  body: Readable;
  size: number;
}

/** Implemented by `FsStorageService` and `S3StorageService`. Inject via `STORAGE_SERVICE`. */
export interface StorageService {
  /** Overwrites an existing object. */
  putObject(input: PutObjectInput): Promise<void>;

  getObject(key: string): Promise<GetObjectResult>;

  /** Succeeds when the key does not exist. */
  deleteObject(key: string): Promise<void>;

  /** Succeeds when some keys do not exist. */
  deleteObjects(keys: string[]): Promise<void>;
}
