import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type File as UploadedFile } from "@abinest/contracts";

import { createPendingFiles, type PendingFilesClient } from "../../src/lib/pending-files.ts";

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
    localIssue(file) {
      return client.localIssue ? client.localIssue(file) : null;
    },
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
      claimed?.map((file) => file.id),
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

  it("rejects a disallowed mime without uploading", () => {
    const { queue, uploads } = queueWith({
      localIssue() {
        return "mime";
      },
    });
    queue.add([pdfFile()]);
    assert.equal(queue.snapshot().files.length, 0);
    assert.equal(queue.snapshot().rejected, true);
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
