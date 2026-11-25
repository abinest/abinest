import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { avatarExportSide, avatarFileFromBlob } from "../../src/lib/avatar-crop.ts";

describe("avatar-crop", () => {
  it("keeps the export square and does not upscale", () => {
    assert.equal(avatarExportSide(2000, 1800), 512);
    assert.equal(avatarExportSide(100, 80), 80);
    assert.equal(avatarExportSide(0, 400), 0);
  });

  it("builds a jpeg file named avatar.jpg", () => {
    const file = avatarFileFromBlob(new Blob(["jpeg"], { type: "image/jpeg" }));
    assert.equal(file.type, "image/jpeg");
    assert.equal(file.name, "avatar.jpg");
  });
});
