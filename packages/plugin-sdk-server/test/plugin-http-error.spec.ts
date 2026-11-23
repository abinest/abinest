import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isPluginHttpError, PluginHttpError } from "../src/plugin-http-error.js";

describe("PluginHttpError", () => {
  it("constructs with a valid status and code", () => {
    const error = new PluginHttpError(409, "POLL_CLOSED", "Poll is closed");
    assert.equal(error.status, 409);
    assert.equal(error.code, "POLL_CLOSED");
    assert.equal(error.message, "Poll is closed");
    assert.ok(error instanceof Error);
    assert.equal(isPluginHttpError(error), true);
  });

  it("defaults the message to the code", () => {
    assert.equal(new PluginHttpError(404, "NOT_HERE").message, "NOT_HERE");
  });

  it("rejects a status outside the allowed set", () => {
    assert.throws(() => new PluginHttpError(500 as 400, "BOOM"), RangeError);
  });

  it("rejects a malformed code", () => {
    assert.throws(() => new PluginHttpError(400, "bad"), RangeError);
    assert.throws(() => new PluginHttpError(400, "A".repeat(65)), RangeError);
  });
});

describe("isPluginHttpError", () => {
  it("recognises a plain object carrying the brand", () => {
    const lookalike = {
      [Symbol.for("abinest.plugin-http-error")]: true,
      status: 422,
      code: "BAD_INPUT",
    };
    assert.equal(isPluginHttpError(lookalike), true);
  });

  it("rejects unbranded or invalid values", () => {
    assert.equal(isPluginHttpError({ status: 422, code: "BAD_INPUT" }), false);
    assert.equal(
      isPluginHttpError({
        [Symbol.for("abinest.plugin-http-error")]: true,
        status: 500,
        code: "X",
      }),
      false,
    );
    assert.equal(isPluginHttpError(null), false);
    assert.equal(isPluginHttpError(new Error("x")), false);
  });
});
