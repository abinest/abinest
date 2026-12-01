import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { registerSchema } from "../../src/auth/auth.schema";

describe("register body", () => {
  const body = { email: "ali@acme.com", password: "long-enough" };
  const accepts = (extra: Record<string, unknown>) =>
    registerSchema.safeParse({ ...body, ...extra }).success;

  it("takes an optional join token of 1 to 256 characters", () => {
    assert.equal(accepts({}), true);
    assert.equal(accepts({ joinToken: "a" }), true);
    assert.equal(accepts({ joinToken: "a".repeat(256) }), true);
    assert.equal(accepts({ joinToken: "" }), false);
    assert.equal(accepts({ joinToken: "a".repeat(257) }), false);
    assert.equal(accepts({ joinToken: null }), false);
  });
});
