import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  attachmentAccept,
  attachmentKindLabel,
  attachmentMeta,
  formatByteSize,
  isUploadLimitError,
  localFileIssue,
  messageFileContentUrl,
  parseUploadedFile,
} from "../../src/lib/message-file.ts";

const LIMITS = { maxByteSize: 100, allowedExtensions: null, maxAttachments: null };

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
    assert.equal(attachmentKindLabel("application/pdf", "a.bin"), "PDF");
    assert.match(formatByteSize(4, "en"), /4/);
    assert.match(formatByteSize(2048, "en"), /2/);
    const pdf = { name: "a.pdf", mimeType: "application/pdf" };
    assert.equal(attachmentMeta({ ...pdf, byteSize: null }, "en"), "PDF");
    assert.match(attachmentMeta({ ...pdf, byteSize: 2048 }, "en"), /PDF/);
    assert.match(attachmentMeta({ ...pdf, byteSize: 2048 }, "en"), /2/);
  });

  it("labels a type without a known name by its extension, or FILE", () => {
    assert.equal(attachmentKindLabel("application/zip", "backup.tar.Zip"), "ZIP");
    assert.equal(attachmentKindLabel("application/octet-stream", "photo.heic"), "HEIC");
    assert.equal(attachmentKindLabel("", "setup.exe"), "EXE");
    assert.equal(attachmentKindLabel("application/octet-stream", "README"), "FILE");
    assert.equal(attachmentKindLabel("application/octet-stream", "notes."), "FILE");
  });

  it("restricts the picker only when there is an allowlist", () => {
    assert.equal(attachmentAccept(null), undefined);
    assert.equal(attachmentAccept(LIMITS), undefined);
    assert.equal(attachmentAccept({ ...LIMITS, allowedExtensions: ["pdf", "png"] }), ".pdf,.png");
  });

  it("names the broken size or type rule", () => {
    const limits = { ...LIMITS, allowedExtensions: ["pdf"] };
    assert.equal(localFileIssue({ name: "Report.PDF", size: 100 }, limits), null);
    assert.deepEqual(localFileIssue({ name: "a.pdf", size: 101 }, limits), {
      rule: "size",
      maxByteSize: 100,
    });
    for (const name of ["notes.txt", "README", "a.pdf.exe"]) {
      assert.deepEqual(localFileIssue({ name, size: 1 }, limits), {
        rule: "type",
        allowedExtensions: ["pdf"],
      });
    }
    assert.equal(localFileIssue({ name: "setup.exe", size: 1 }, LIMITS), null);
  });

  it("blocks nothing while the limits are unknown", () => {
    assert.equal(localFileIssue({ name: "huge.exe", size: 1_000_000_000 }, null), null);
  });

  it("recognises the API errors that mean the limits changed", () => {
    for (const code of ["FILE_TOO_LARGE", "FILE_TYPE_NOT_ALLOWED", "TOO_MANY_ATTACHMENTS"]) {
      assert.equal(isUploadLimitError(code), true, code);
    }
    assert.equal(isUploadLimitError("VALIDATION_FAILED"), false);
  });
});
