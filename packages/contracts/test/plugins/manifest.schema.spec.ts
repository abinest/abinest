import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pluginManifestSchema } from "../../src/plugins/manifest.schema";

const engines = { core: "^0.1.0", sdk: "^0.1.0" };
const base = { id: "hello", version: "0.0.1", engines };

function accepts(input: unknown): boolean {
  return pluginManifestSchema.safeParse(input).success;
}

describe("pluginManifestSchema", () => {
  it("accepts hello 0.0.1", () => {
    assert.deepEqual(pluginManifestSchema.parse(base), base);
  });

  it("accepts persona name", () => {
    const input = { ...base, persona: { name: "Hello" } };
    assert.deepEqual(pluginManifestSchema.parse(input), input);
  });

  it("rejects boolean persona, extra persona keys, and empty name", () => {
    assert.equal(accepts({ ...base, persona: true }), false);
    assert.equal(accepts({ ...base, persona: { name: "Hello", avatar: "x" } }), false);
    assert.equal(accepts({ ...base, persona: { name: "" } }), false);
  });

  it("rejects Hello", () => {
    assert.equal(accepts({ ...base, id: "Hello" }), false);
    assert.equal(accepts({ ...base, id: "hello_plugin" }), false);
  });

  it("accepts ui true and false", () => {
    for (const ui of [true, false]) {
      assert.deepEqual(pluginManifestSchema.parse({ ...base, ui }), { ...base, ui });
    }
  });

  it("rejects non-boolean ui", () => {
    for (const ui of ["yes", 1]) {
      assert.equal(accepts({ ...base, ui }), false);
    }
  });

  it("accepts storage true and false", () => {
    for (const storage of [true, false]) {
      assert.deepEqual(pluginManifestSchema.parse({ ...base, storage }), { ...base, storage });
    }
  });

  it("rejects extra fields", () => {
    assert.equal(accepts({ ...base, entry: "dist/index.js" }), false);
  });

  it("accepts listing fields and trims the texts", () => {
    assert.deepEqual(
      pluginManifestSchema.parse({
        ...base,
        name: " Hello ",
        description: " Says hello ",
        category: "developer-tools",
      }),
      { ...base, name: "Hello", description: "Says hello", category: "developer-tools" },
    );
  });

  it("accepts a well-formed category outside the list", () => {
    assert.equal(accepts({ ...base, category: "security" }), true);
  });

  it("rejects empty, over-long and malformed listing fields", () => {
    assert.equal(accepts({ ...base, name: " " }), false);
    assert.equal(accepts({ ...base, name: "n".repeat(81) }), false);
    assert.equal(accepts({ ...base, description: "" }), false);
    assert.equal(accepts({ ...base, description: "d".repeat(201) }), false);
    assert.equal(accepts({ ...base, category: "Developer Tools" }), false);
    assert.equal(accepts({ ...base, category: "a".repeat(33) }), false);
  });

  it("rejects non-boolean storage", () => {
    assert.equal(accepts({ ...base, storage: "yes" }), false);
    assert.equal(accepts({ ...base, storage: 1 }), false);
  });

  it("rejects prerelease versions", () => {
    assert.equal(accepts({ ...base, version: "0.0.1-alpha" }), false);
  });

  describe("engines", () => {
    it("rejects a manifest without engines", () => {
      assert.equal(accepts({ id: "hello", version: "0.0.1" }), false);
    });

    it("accepts caret and compound ranges", () => {
      assert.equal(accepts({ ...base, engines: { core: ">=0.1.0 <1.0.0", sdk: "^0.1.0" } }), true);
      assert.equal(accepts({ ...base, engines: { core: "^0.1.0 || ^1.0.0", sdk: "1.x" } }), true);
    });

    it("accepts the wildcard range", () => {
      assert.equal(accepts({ ...base, engines: { core: "*", sdk: "*" } }), true);
    });

    it("accepts a valid range that no real version satisfies", () => {
      assert.equal(accepts({ ...base, engines: { core: "^99.0.0", sdk: "^99.0.0" } }), true);
    });

    it("rejects invalid, empty and non-string ranges", () => {
      for (const bad of ["not a range", "", 1, null]) {
        assert.equal(accepts({ ...base, engines: { ...engines, core: bad } }), false);
        assert.equal(accepts({ ...base, engines: { ...engines, sdk: bad } }), false);
      }
    });

    it("rejects a missing core or sdk key", () => {
      assert.equal(accepts({ ...base, engines: { core: "^0.1.0" } }), false);
      assert.equal(accepts({ ...base, engines: { sdk: "^0.1.0" } }), false);
      assert.equal(accepts({ ...base, engines: {} }), false);
    });

    it("rejects unknown engines keys", () => {
      assert.equal(accepts({ ...base, engines: { ...engines, node: ">=22" } }), false);
    });
  });
});
