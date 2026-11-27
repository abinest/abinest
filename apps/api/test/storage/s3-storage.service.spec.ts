import { Readable } from "node:stream";

import { ErrorCode } from "@abinest/contracts";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Logger } from "@nestjs/common";

import { S3StorageService } from "../../src/storage/s3-storage.service";

describe("S3StorageService", () => {
  let send: jest.Mock;
  let storage: S3StorageService;

  beforeEach(() => {
    // `send` is overloaded; only its promise form is used.
    send = jest.spyOn(S3Client.prototype, "send") as unknown as jest.Mock;
    send.mockResolvedValue({});
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    storage = new S3StorageService({
      driver: "s3",
      endpoint: "http://localhost:9000",
      region: "us-east-1",
      accessKeyId: "access",
      secretAccessKey: "secret",
      bucket: "uploads",
      forcePathStyle: true,
    });
  });

  afterEach(() => {
    storage.onModuleDestroy();
    jest.restoreAllMocks();
  });

  function sentCommand(): { input: unknown } {
    return send.mock.calls[0]![0] as { input: unknown };
  }

  it("puts the body with its content type and length", async () => {
    const body = Buffer.from("hello");

    await storage.putObject({ key: "files/a", body, contentType: "text/plain", contentLength: 5 });

    expect(sentCommand()).toBeInstanceOf(PutObjectCommand);
    expect(sentCommand().input).toEqual({
      Bucket: "uploads",
      Key: "files/a",
      Body: body,
      ContentType: "text/plain",
      ContentLength: 5,
    });
  });

  it("returns the body and its size", async () => {
    const body = Readable.from(["hello"]);
    send.mockResolvedValue({ Body: body, ContentLength: 5 });

    await expect(storage.getObject("files/a")).resolves.toEqual({ body, size: 5 });
    expect(sentCommand()).toBeInstanceOf(GetObjectCommand);
    expect(sentCommand().input).toEqual({ Bucket: "uploads", Key: "files/a" });
  });

  it.each([
    ["by error name", { name: "NoSuchKey" }],
    ["by status code", { $metadata: { httpStatusCode: 404 } }],
  ])("reports a missing object %s", async (_label, failure) => {
    send.mockRejectedValue(failure);

    await expect(storage.getObject("files/missing")).rejects.toMatchObject({
      code: ErrorCode.STORAGE_OBJECT_NOT_FOUND,
    });
  });

  it("reports a response without a body as not found", async () => {
    await expect(storage.getObject("files/a")).rejects.toMatchObject({
      code: ErrorCode.STORAGE_OBJECT_NOT_FOUND,
    });
  });

  it("maps any other failure to an operation error", async () => {
    send.mockRejectedValue(new Error("connection refused"));

    await expect(storage.putObject({ key: "files/a", body: "x" })).rejects.toMatchObject({
      code: ErrorCode.STORAGE_OPERATION_FAILED,
    });
  });

  it("deletes one key", async () => {
    await storage.deleteObject("files/a");

    expect(sentCommand()).toBeInstanceOf(DeleteObjectCommand);
    expect(sentCommand().input).toEqual({ Bucket: "uploads", Key: "files/a" });
  });

  it("deletes many keys in one request", async () => {
    await storage.deleteObjects(["files/a", "files/b"]);

    expect(send).toHaveBeenCalledTimes(1);
    expect(sentCommand()).toBeInstanceOf(DeleteObjectsCommand);
    expect(sentCommand().input).toEqual({
      Bucket: "uploads",
      Delete: { Objects: [{ Key: "files/a" }, { Key: "files/b" }], Quiet: true },
    });
  });

  it("sends nothing for an empty list", async () => {
    await storage.deleteObjects([]);

    expect(send).not.toHaveBeenCalled();
  });
});
