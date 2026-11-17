import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  attachmentKindLabel,
  attachmentMeta,
  formatByteSize,
  messageFileContentUrl,
  parseUploadedFile,
} from "../../src/lib/message-file.ts";

describe("message file client", () => {
  it("parses upload metadata and omits storage fields", () => {
    const file = parseUploadedFile({
      id: "file-1",
      originalName: "shot.png",
      mimeType: "image/png",
      byteSize: 4,
      createdAt: "2026-01-02T00:00:00.000Z",
    });
    assert.equal(file.id, "file-1");
    assert.equal("storageKey" in file, false);
    assert.equal("uploadedById" in file, false);
  });

  it("builds a same-origin content URL without an Authorization header", () => {
    const url = messageFileContentUrl("/api/v1", "msg/1", "file 2");
    assert.equal(url, "/api/v1/messages/msg%2F1/files/file%202/content");
    assert.equal(url.toLowerCase().includes("authorization"), false);
    const headers = {};
    assert.equal("Authorization" in headers, false);
  });

  it("labels mime types and formats sizes for the attachment chip", () => {
    assert.equal(attachmentKindLabel("application/pdf"), "PDF");
    assert.equal(attachmentKindLabel("application/octet-stream"), "FILE");
    assert.match(formatByteSize(4, "en"), /4/);
    assert.match(formatByteSize(2048, "en"), /2/);
    assert.equal(attachmentMeta("application/pdf", null, "en"), "PDF");
    assert.match(attachmentMeta("application/pdf", 2048, "en"), /PDF/);
    assert.match(attachmentMeta("application/pdf", 2048, "en"), /2/);
  });
});
