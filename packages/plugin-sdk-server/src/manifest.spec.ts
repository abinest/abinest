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

  it("accepts persona name", () => {
    assert.deepEqual(
      pluginManifestSchema.parse({
        id: "hello",
        version: "0.0.1",
        persona: { name: "Hello" },
      }),
      { id: "hello", version: "0.0.1", persona: { name: "Hello" } },
    );
  });

  it("rejects boolean persona, extra persona keys, and empty name", () => {
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", persona: true }).success,
      false,
    );
    assert.equal(
      pluginManifestSchema.safeParse({
        id: "hello",
        version: "0.0.1",
        persona: { name: "Hello", avatar: "x" },
      }).success,
      false,
    );
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", persona: { name: "" } })
        .success,
      false,
    );
  });

  it("rejects Hello", () => {
    assert.equal(pluginManifestSchema.safeParse({ id: "Hello", version: "0.0.1" }).success, false);
  });

  it("accepts ui true and false", () => {
    assert.deepEqual(pluginManifestSchema.parse({ id: "hello", version: "0.0.1", ui: true }), {
      id: "hello",
      version: "0.0.1",
      ui: true,
    });
    assert.deepEqual(pluginManifestSchema.parse({ id: "hello", version: "0.0.1", ui: false }), {
      id: "hello",
      version: "0.0.1",
      ui: false,
    });
  });

  it("rejects non-boolean ui", () => {
    for (const ui of ["yes", 1]) {
      assert.equal(
        pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", ui }).success,
        false,
      );
    }
  });

  it("accepts storage true and false", () => {
    assert.deepEqual(pluginManifestSchema.parse({ id: "hello", version: "0.0.1", storage: true }), {
      id: "hello",
      version: "0.0.1",
      storage: true,
    });
    assert.deepEqual(
      pluginManifestSchema.parse({ id: "hello", version: "0.0.1", storage: false }),
      { id: "hello", version: "0.0.1", storage: false },
    );
  });

  it("rejects extra fields", () => {
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", name: "Hello" }).success,
      false,
    );
  });

  it("rejects non-boolean storage", () => {
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", storage: "yes" }).success,
      false,
    );
    assert.equal(
      pluginManifestSchema.safeParse({ id: "hello", version: "0.0.1", storage: 1 }).success,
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
