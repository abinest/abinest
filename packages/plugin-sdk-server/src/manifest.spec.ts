import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pluginManifestSchema } from "./manifest.js";

describe("pluginManifestSchema", () => {
  it("accepts hello 0.0.1", () => {
    assert.deepEqual(pluginManifestSchema.parse({ id: "hello", version: "0.0.1" }), {
      id: "hello",
      version: "0.0.1",
    });
  });

  it("rejects Hello", () => {
    assert.equal(pluginManifestSchema.safeParse({ id: "Hello", version: "0.0.1" }).success, false);
  });

  it("rejects extra fields", () => {
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", name: "Hello" }).success,
      false,
    );
  });

  it("rejects prerelease versions", () => {
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1-alpha" }).success,
      false,
    );
  });
});
