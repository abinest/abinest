import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pluginManifestSchema } from "../../src/plugins/manifest.schema";

const engines = { abinest: ">=0.3.0" };
const deprecatedEngines = { core: "^0.2.0", sdk: "^0.2.0" };
const base = { id: "hello", version: "0.0.1", engines };

const combinationMessage =
  "Declare either engines.abinest, or the deprecated engines.core with engines.sdk";

function accepts(input: unknown): boolean {
  return pluginManifestSchema.safeParse(input).success;
}

function issuesFor(input: unknown): { path: string; message: string }[] {
  const result = pluginManifestSchema.safeParse({ ...base, engines: input });
  return (result.error?.issues ?? []).map(({ path, message }) => ({
    path: path.join("."),
    message,
  }));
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

    it("accepts the abinest form", () => {
      assert.deepEqual(pluginManifestSchema.parse(base), base);
    });

    it("accepts the deprecated core and sdk form", () => {
      const input = { ...base, engines: deprecatedEngines };
      assert.deepEqual(pluginManifestSchema.parse(input), input);
    });

    it("accepts caret and compound ranges", () => {
      for (const abinest of ["^0.3.0", ">=0.2.0 <1.0.0", "^0.2.0 || ^1.0.0"]) {
        assert.equal(accepts({ ...base, engines: { abinest } }), true, abinest);
      }
    });

    it("accepts the wildcard range", () => {
      assert.equal(accepts({ ...base, engines: { abinest: "*" } }), true);
      assert.equal(accepts({ ...base, engines: { core: "*", sdk: "*" } }), true);
    });

    it("accepts a valid range that no real version satisfies", () => {
      assert.equal(accepts({ ...base, engines: { abinest: "^99.0.0" } }), true);
    });

    for (const bad of ["not a range", "", 1, null]) {
      it(`rejects ${JSON.stringify(bad)} as engines.abinest`, () => {
        const issues = issuesFor({ abinest: bad });
        assert.deepEqual(
          issues.map(({ path }) => path),
          ["engines.abinest"],
        );
      });

      it(`rejects ${JSON.stringify(bad)} as a deprecated range`, () => {
        for (const field of ["core", "sdk"]) {
          const issues = issuesFor({ ...deprecatedEngines, [field]: bad });
          assert.deepEqual(
            issues.map(({ path }) => path),
            [`engines.${field}`],
          );
        }
      });
    }

    const wrongCombinations = [
      { title: "both forms", input: { ...engines, ...deprecatedEngines } },
      { title: "abinest with core", input: { ...engines, core: "^0.2.0" } },
      { title: "abinest with sdk", input: { ...engines, sdk: "^0.2.0" } },
      { title: "core alone", input: { core: "^0.2.0" } },
      { title: "sdk alone", input: { sdk: "^0.2.0" } },
      { title: "no keys", input: {} },
    ];

    for (const { title, input } of wrongCombinations) {
      it(`rejects ${title} with a message that names both forms`, () => {
        assert.deepEqual(issuesFor(input), [{ path: "engines", message: combinationMessage }]);
      });
    }

    it("names both forms when a wrong combination also has a value of the wrong type", () => {
      const issues = issuesFor({ ...deprecatedEngines, abinest: 1 });
      assert.deepEqual(
        issues.map(({ path }) => path),
        ["engines.abinest", "engines"],
      );
      assert.equal(issues.at(-1)?.message, combinationMessage);
    });

    it("rejects an unknown key in either form", () => {
      for (const form of [engines, deprecatedEngines]) {
        assert.deepEqual(issuesFor({ ...form, node: ">=22" }), [
          { path: "engines", message: 'Unrecognized key: "node"' },
        ]);
      }
    });

    it("rejects engines that is not an object without a combination message", () => {
      for (const input of ["^0.3.0", null, []]) {
        const issues = issuesFor(input);
        assert.equal(issues.length, 1);
        assert.notEqual(issues[0]?.message, combinationMessage);
      }
    });
  });
});
