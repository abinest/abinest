import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defaultStatusForCode, ErrorCode } from "../../src/errors/error-code";

describe("defaultStatusForCode", () => {
  it("maps plugin registry codes to their statuses", () => {
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_NOT_IN_REGISTRY), 404);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_ALREADY_INSTALLED), 409);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_INCOMPATIBLE), 422);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED), 502);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_ARCHIVE_INVALID), 502);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE), 503);
  });
});
