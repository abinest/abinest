import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { problemDetailSchema } from "../../src/errors/problem-detail";

const base = {
  type: "about:blank",
  title: "Conflict",
  traceId: "t1",
};

describe("problemDetailSchema", () => {
  it("parses a plugin rejection with its plugin code", () => {
    const parsed = problemDetailSchema.parse({
      ...base,
      status: 409,
      code: "PLUGIN_REJECTED",
      pluginCode: "POLL_CLOSED",
    });
    assert.equal(parsed.code, "PLUGIN_REJECTED");
    assert.equal(parsed.pluginCode, "POLL_CLOSED");
  });

  it("keeps pluginCode optional", () => {
    const parsed = problemDetailSchema.parse({ ...base, status: 404, code: "NOT_FOUND" });
    assert.equal(parsed.pluginCode, undefined);
  });

  it("rejects a plugin code in the shared code member", () => {
    const result = problemDetailSchema.safeParse({ ...base, status: 409, code: "POLL_CLOSED" });
    assert.equal(result.success, false);
  });
});
