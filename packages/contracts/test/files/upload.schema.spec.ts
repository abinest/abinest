import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  fileExtensionOf,
  INLINE_MIME_TYPES,
  UPLOAD_PRESETS,
  uploadLimitsSchema,
} from "../../src/files/upload.schema";

describe("fileExtensionOf", () => {
  it("takes the lowercased text after the last dot", () => {
    assert.equal(fileExtensionOf("Report.PDF"), "pdf");
    assert.equal(fileExtensionOf("backup.tar.gz"), "gz");
    assert.equal(fileExtensionOf(".env"), "env");
    assert.equal(fileExtensionOf(`${"a".repeat(300)}.png`), "png");
  });

  it("is null without an extension", () => {
    assert.equal(fileExtensionOf("README"), null);
    assert.equal(fileExtensionOf("archive."), null);
    assert.equal(fileExtensionOf(""), null);
  });
});

describe("upload limits", () => {
  const limits = { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null };

  it("accepts exactly the three limits", () => {
    assert.equal(uploadLimitsSchema.safeParse(limits).success, true);
    assert.equal(uploadLimitsSchema.safeParse({ ...limits, extra: 1 }).success, false);
    assert.equal(uploadLimitsSchema.safeParse({ maxByteSize: 10_485_760 }).success, false);
  });
});

describe("upload presets", () => {
  const rasterImages = ["image/jpeg", "image/png", "image/gif", "image/webp"];

  it("has only the image preset, capped at 5 MiB", () => {
    assert.deepEqual(Object.keys(UPLOAD_PRESETS), ["image"]);
    assert.equal(UPLOAD_PRESETS.image.maxByteSize, 5_242_880);
    assert.deepEqual([...UPLOAD_PRESETS.image.mimeTypes], rasterImages);
  });

  it("shows only raster images inline", () => {
    assert.deepEqual([...INLINE_MIME_TYPES], rasterImages);
  });
});
