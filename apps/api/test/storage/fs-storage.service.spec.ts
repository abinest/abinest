import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";

import { ErrorCode } from "@abinest/contracts";
import { Logger } from "@nestjs/common";

import { FsStorageService } from "../../src/storage/fs-storage.service";

describe("FsStorageService", () => {
  let sandbox: string;
  let root: string;
  let storage: FsStorageService;
  let warn: jest.SpyInstance;

  beforeEach(async () => {
    sandbox = await mkdtemp(join(tmpdir(), "abinest-storage-"));
    root = join(sandbox, "root");
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    storage = new FsStorageService(root);
    await storage.onModuleInit();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(sandbox, { recursive: true, force: true });
  });

  async function read(key: string): Promise<string> {
    const { body } = await storage.getObject(key);
    return (await buffer(body)).toString();
  }

  it("creates a missing root", async () => {
    await expect(readdir(root)).resolves.toEqual([]);
  });

  it("stores an object as a file under the root and returns its size", async () => {
    const bytes = Buffer.alloc(100 * 1024, 7);

    await storage.putObject({ key: "files/a", body: bytes });
    const result = await storage.getObject("files/a");

    expect(result.size).toBe(bytes.length);
    await expect(buffer(result.body)).resolves.toEqual(bytes);
    await expect(readFile(join(root, "files/a"))).resolves.toEqual(bytes);
  });

  it.each([
    ["a string", "hello"],
    ["a Uint8Array", new Uint8Array(Buffer.from("hello"))],
    ["a stream", Readable.from(["hel", "lo"])],
  ])("accepts %s body", async (_label, body) => {
    await storage.putObject({ key: "files/a", body });

    await expect(read("files/a")).resolves.toBe("hello");
  });

  it("replaces an existing object and leaves no temp file", async () => {
    await storage.putObject({ key: "users/1/avatar-sm.webp", body: "old" });
    await storage.putObject({ key: "users/1/avatar-sm.webp", body: "newer" });

    await expect(read("users/1/avatar-sm.webp")).resolves.toBe("newer");
    await expect(readdir(join(root, ".tmp"))).resolves.toEqual([]);
  });

  it("keeps the previous object when the body stream fails", async () => {
    await storage.putObject({ key: "files/a", body: "previous" });
    const failing = Readable.from(
      (function* () {
        yield "partial";
        throw new Error("stream broke");
      })(),
    );

    await expect(storage.putObject({ key: "files/a", body: failing })).rejects.toMatchObject({
      code: ErrorCode.STORAGE_OPERATION_FAILED,
    });
    await expect(read("files/a")).resolves.toBe("previous");
    await expect(readdir(join(root, ".tmp"))).resolves.toEqual([]);
  });

  it("clears temp files left by a crash", async () => {
    await storage.putObject({ key: "files/a", body: "x" });
    await writeFile(join(root, ".tmp", "leftover"), "partial");

    await storage.onModuleInit();

    await expect(readdir(root)).resolves.toEqual(["files"]);
  });

  it.each(["files/missing", "files", "files/a/child"])("reports %s as not found", async (key) => {
    await storage.putObject({ key: "files/a", body: "x" });

    await expect(storage.getObject(key)).rejects.toMatchObject({
      code: ErrorCode.STORAGE_OBJECT_NOT_FOUND,
    });
  });

  it.each([
    "",
    "../outside",
    "files/../../outside",
    "/etc/passwd",
    "a//b",
    "a/",
    "./a",
    ".tmp/x",
    "files/.hidden",
    "a\\b",
    "a\0b",
  ])("rejects the key %j without touching the filesystem", async (key) => {
    await writeFile(join(sandbox, "outside"), "untouched");
    await storage.putObject({ key: "files/keep", body: "x" });
    const rejected = { code: ErrorCode.STORAGE_OPERATION_FAILED };

    await expect(storage.putObject({ key, body: "evil" })).rejects.toMatchObject(rejected);
    await expect(storage.getObject(key)).rejects.toMatchObject(rejected);
    await expect(storage.deleteObject(key)).rejects.toMatchObject(rejected);
    await expect(storage.deleteObjects(["files/keep", key])).rejects.toMatchObject(rejected);

    await expect(readFile(join(sandbox, "outside"), "utf8")).resolves.toBe("untouched");
    await expect(read("files/keep")).resolves.toBe("x");
    await expect(readdir(sandbox)).resolves.toEqual(["outside", "root"]);
  });

  it("deletes a missing key without failing", async () => {
    await storage.putObject({ key: "files/a", body: "x" });

    await expect(storage.deleteObject("files/missing")).resolves.toBeUndefined();
    await expect(storage.deleteObject("files/a/child")).resolves.toBeUndefined();
  });

  it("deletes many keys, including a missing one, and keeps the root", async () => {
    await storage.putObject({ key: "files/a", body: "x" });
    await storage.putObject({ key: "files/b", body: "y" });

    await storage.deleteObjects(["files/a", "files/missing", "files/b"]);
    await storage.deleteObjects([]);

    await expect(readdir(join(root, "files"))).resolves.toEqual([]);
  });

  it("fails boot naming STORAGE_DIR when the root cannot be created", async () => {
    await writeFile(join(sandbox, "blocker"), "");

    await expect(
      new FsStorageService(join(sandbox, "blocker", "root")).onModuleInit(),
    ).rejects.toThrow(/STORAGE_DIR/);
  });

  it("does not warn when no S3 variable is set", () => {
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns once, naming the ignored S3 variables", async () => {
    await new FsStorageService(root, ["STORAGE_ENDPOINT", "STORAGE_BUCKET"]).onModuleInit();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toMatch(/STORAGE_ENDPOINT, STORAGE_BUCKET.*STORAGE_DRIVER=s3/);
  });
});
