import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type File as UploadedFile, type UploadLimits } from "@abinest/contracts";

import { localFileIssue } from "../../src/lib/message-file.ts";
import { createPendingFiles, type PendingFilesClient } from "../../src/lib/pending-files.ts";

function limitsOf(overrides: Partial<UploadLimits> = {}): UploadLimits {
  return { maxByteSize: 100, allowedExtensions: null, maxAttachments: null, ...overrides };
}

/** Lets the limits read that precedes every upload settle. */
function tick(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

function pdfFile(name = "doc.pdf"): File {
  return new File([Uint8Array.of(1, 2, 3, 4)], name, { type: "application/pdf" });
}

function uploaded(id: string, name = "doc.pdf"): UploadedFile {
  return {
    id,
    originalName: name,
    mimeType: "application/pdf",
    byteSize: 4,
    createdAt: "2026-01-02T00:00:00.000Z",
  };
}

function queueWith(client: Partial<PendingFilesClient>) {
  const uploads: File[] = [];
  const removed: string[] = [];
  let nextId = 0;
  const queue = createPendingFiles({
    async upload(file, options) {
      uploads.push(file);
      return client.upload ? client.upload(file, options) : uploaded(`file-${++nextId}`, file.name);
    },
    async remove(id) {
      removed.push(id);
      await client.remove?.(id);
    },
    limits: () => client.limits?.() ?? null,
    readLimits: async () => (client.readLimits ? client.readLimits() : null),
    localIssue: localFileIssue,
    previewUrl() {
      return null;
    },
    errorCode() {
      return "network";
    },
  });
  return { queue, uploads, removed };
}

describe("pending files", () => {
  it("keeps an attached file local until claim", () => {
    const { queue, uploads } = queueWith({});
    queue.add([pdfFile()]);
    assert.equal(queue.snapshot().files.length, 1);
    assert.equal(queue.snapshot().files[0]?.fileId, null);
    assert.equal(queue.snapshot().files[0]?.uploading, false);
    assert.equal(queue.snapshot().files[0]?.progress, 0);
    assert.equal(uploads.length, 0);
  });

  it("does not upload a file that is removed before send", () => {
    const { queue, uploads, removed } = queueWith({});
    queue.add([pdfFile()]);
    const key = queue.snapshot().files[0]?.clientKey;
    assert.ok(key);
    queue.remove(key);
    assert.equal(queue.snapshot().files.length, 0);
    assert.equal(uploads.length, 0);
    assert.deepEqual(removed, []);
  });

  it("uploads remaining files only when claiming for send", async () => {
    const { queue, uploads } = queueWith({});
    queue.add([pdfFile("a.pdf"), pdfFile("b.pdf")]);
    const claimed = await queue.claimReady();
    assert.equal(uploads.length, 2);
    assert.equal(claimed?.length, 2);
    assert.deepEqual(
      claimed.map((file) => file.id),
      ["file-1", "file-2"],
    );
    assert.equal(queue.snapshot().files.length, 0);
  });

  it("keeps files in the rail when an upload fails", async () => {
    const { queue, uploads } = queueWith({
      async upload() {
        throw new Error("network");
      },
    });
    queue.add([pdfFile()]);
    const claimed = await queue.claimReady();
    assert.equal(claimed, null);
    assert.equal(uploads.length, 1);
    assert.equal(queue.snapshot().files.length, 1);
    assert.equal(queue.snapshot().files[0]?.fileId, null);
    assert.equal(queue.snapshot().files[0]?.uploading, false);
    assert.equal(queue.snapshot().files[0]?.progress, 0);
    assert.equal(queue.snapshot().errorCode, "network");
  });

  it("deletes a send-time upload that finishes after remove", async () => {
    let finish!: (value: UploadedFile) => void;
    const { queue, uploads, removed } = queueWith({
      upload() {
        return new Promise<UploadedFile>((resolve) => {
          finish = resolve;
        });
      },
    });
    queue.add([pdfFile()]);
    const key = queue.snapshot().files[0]?.clientKey;
    assert.ok(key);
    const claimed = queue.claimReady();
    await tick();
    queue.remove(key);
    finish(uploaded("file-9"));
    assert.equal((await claimed)?.length, 0);
    assert.equal(uploads.length, 1);
    assert.deepEqual(removed, ["file-9"]);
    assert.equal(queue.snapshot().files.length, 0);
  });

  it("reports upload progress while claiming", async () => {
    const pendingUploads: {
      onProgress?: (percent: number) => void;
      resolve: (value: UploadedFile) => void;
    }[] = [];
    const { queue } = queueWith({
      upload(_file, options) {
        return new Promise<UploadedFile>((resolve) => {
          pendingUploads.push({ onProgress: options?.onProgress, resolve });
        });
      },
    });
    queue.add([pdfFile("a.pdf"), pdfFile("b.pdf")]);
    const claimed = queue.claimReady();
    await tick();
    assert.equal(pendingUploads.length, 1);
    assert.equal(queue.snapshot().files[0]?.uploading, true);
    assert.equal(queue.snapshot().files[0]?.progress, 0);
    assert.equal(queue.snapshot().files[1]?.uploading, false);
    pendingUploads[0]?.onProgress?.(40);
    assert.equal(queue.snapshot().files[0]?.progress, 40);
    pendingUploads[0]?.resolve(uploaded("file-1", "a.pdf"));
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    assert.equal(pendingUploads.length, 2);
    assert.equal(queue.snapshot().files[0]?.progress, 100);
    assert.equal(queue.snapshot().files[0]?.uploading, false);
    assert.equal(queue.snapshot().files[1]?.uploading, true);
    assert.equal(queue.snapshot().files[1]?.progress, 0);
    pendingUploads[1]?.resolve(uploaded("file-2", "b.pdf"));
    assert.equal((await claimed)?.length, 2);
    assert.equal(queue.snapshot().files.length, 0);
  });

  it("retries only files that still lack an id after a partial failure", async () => {
    let calls = 0;
    const { queue, uploads } = queueWith({
      async upload(file) {
        calls += 1;
        if (calls === 1) {
          return uploaded("file-a", file.name);
        }
        if (calls === 2) {
          throw new Error("network");
        }
        return uploaded("file-b", file.name);
      },
    });
    queue.add([pdfFile("a.pdf"), pdfFile("b.pdf")]);
    assert.equal(await queue.claimReady(), null);
    assert.equal(queue.snapshot().files[0]?.fileId, "file-a");
    assert.equal(queue.snapshot().files[1]?.fileId, null);
    const claimed = await queue.claimReady();
    assert.equal(uploads.length, 3);
    assert.deepEqual(
      claimed?.map((file) => file.id),
      ["file-a", "file-b"],
    );
  });

  it("keeps a file that breaks the type or size rule out of the rail", () => {
    const { queue, uploads } = queueWith({
      limits: () => limitsOf({ allowedExtensions: ["pdf"] }),
    });
    queue.add([new File(["x"], "notes.txt")]);
    assert.equal(queue.snapshot().files.length, 0);
    assert.deepEqual(queue.snapshot().rejected, { rule: "type", allowedExtensions: ["pdf"] });

    queue.add([new File(["x".repeat(101)], "big.pdf")]);
    assert.equal(queue.snapshot().files.length, 0);
    assert.deepEqual(queue.snapshot().rejected, { rule: "size", maxByteSize: 100 });
    assert.equal(uploads.length, 0);
  });

  it("adds the valid part of a selection and names the first broken rule", () => {
    const { queue } = queueWith({ limits: () => limitsOf({ allowedExtensions: ["pdf"] }) });
    queue.add([pdfFile("a.pdf"), new File(["x"], "b.txt"), pdfFile("c.pdf")]);
    assert.deepEqual(
      queue.snapshot().files.map((file) => file.originalName),
      ["a.pdf", "c.pdf"],
    );
    assert.equal(queue.snapshot().rejected?.rule, "type");
  });

  it("fills the rail only up to the attachment limit", () => {
    const { queue } = queueWith({ limits: () => limitsOf({ maxAttachments: 2 }) });
    queue.add([pdfFile("a.pdf"), pdfFile("b.pdf"), pdfFile("c.pdf")]);
    assert.equal(queue.snapshot().files.length, 2);
    assert.deepEqual(queue.snapshot().rejected, { rule: "count", maxAttachments: 2 });

    queue.add([pdfFile("d.pdf")]);
    assert.equal(queue.snapshot().files.length, 2);

    const key = queue.snapshot().files[0]?.clientKey;
    assert.ok(key);
    queue.remove(key);
    assert.equal(queue.snapshot().rejected, null);
  });

  it("adds any file while the limits are unknown", () => {
    const { queue } = queueWith({});
    queue.add([new File(["x".repeat(500)], "tool.exe")]);
    assert.equal(queue.snapshot().files.length, 1);
    assert.equal(queue.snapshot().rejected, null);
  });

  for (const [label, lowered, rule] of [
    ["count", { maxAttachments: 2 }, "count"],
    ["size", { maxByteSize: 3 }, "size"],
    ["type", { allowedExtensions: ["png"] }, "type"],
  ] as const) {
    it(`uploads nothing and keeps the files when the ${label} limit tightened before send`, async () => {
      const { queue, uploads } = queueWith({
        limits: () => limitsOf(),
        readLimits: async () => limitsOf(lowered as Partial<UploadLimits>),
      });
      queue.add([pdfFile("a.pdf"), pdfFile("b.pdf"), pdfFile("c.pdf")]);

      assert.equal(await queue.claimReady(), null);
      assert.equal(uploads.length, 0);
      assert.equal(queue.snapshot().files.length, 3);
      assert.equal(queue.snapshot().rejected?.rule, rule);
      assert.equal(queue.snapshot().claiming, false);
    });
  }

  it("uploads when the limits cannot be read before send", async () => {
    const { queue, uploads } = queueWith({ readLimits: async () => null });
    queue.add([pdfFile()]);
    assert.equal((await queue.claimReady())?.length, 1);
    assert.equal(uploads.length, 1);
  });

  it("claims once and accepts no new file while a send waits for the limits", async () => {
    const { queue, uploads } = queueWith({});
    queue.add([pdfFile("a.pdf")]);
    const first = queue.claimReady();
    assert.equal(queue.snapshot().claiming, true);
    assert.equal(await queue.claimReady(), null);
    queue.add([pdfFile("b.pdf")]);
    assert.equal((await first)?.length, 1);
    assert.equal(uploads.length, 1);
    assert.equal(queue.snapshot().claiming, false);
  });

  it("sends nothing when the queue is cleared while a send waits for the limits", async () => {
    const { queue, uploads } = queueWith({});
    queue.add([pdfFile()]);
    const claimed = queue.claimReady();
    queue.clear();
    assert.equal(await claimed, null);
    assert.equal(uploads.length, 0);
  });

  it("deletes an already uploaded chip that is removed after a failed claim", async () => {
    let calls = 0;
    const { queue, removed } = queueWith({
      async upload(file) {
        calls += 1;
        if (calls === 1) {
          return uploaded("file-a", file.name);
        }
        throw new Error("network");
      },
    });
    queue.add([pdfFile("a.pdf"), pdfFile("b.pdf")]);
    await queue.claimReady();
    const key = queue.snapshot().files[0]?.clientKey;
    assert.ok(key);
    queue.remove(key);
    assert.deepEqual(removed, ["file-a"]);
    assert.equal(queue.snapshot().files.length, 1);
  });
});
