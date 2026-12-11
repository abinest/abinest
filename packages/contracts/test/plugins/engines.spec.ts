import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  allowsCoreBelow,
  checkPluginEngines,
  isUnversioned,
  PLUGIN_LISTING_MIN_CORE,
  releaseVersion,
} from "../../src/plugins/engines";

const engines = { core: "^0.1.0", sdk: "^0.1.0" };

describe("allowsCoreBelow", () => {
  const allows = (range: string) => allowsCoreBelow(range, PLUGIN_LISTING_MIN_CORE);

  it("is false for ranges that start at 0.2.0 or later", () => {
    for (const range of ["^0.2.0", ">=0.2.0", "~0.2.1", ">=0.2.0-0", "^0.2.0 || ^1.0.0"]) {
      assert.equal(allows(range), false, range);
    }
  });

  it("is true for ranges that reach an older host", () => {
    for (const range of ["^0.1.0", "*", ">=0.1.0", "<1.0.0", "^0.1.0 || ^0.2.0"]) {
      assert.equal(allows(range), true, range);
    }
  });
});

describe("releaseVersion", () => {
  it("drops prerelease and build tags", () => {
    assert.equal(releaseVersion("0.1.0-snapshot-20261117"), "0.1.0");
    assert.equal(releaseVersion("1.2.3+build.5"), "1.2.3");
    assert.equal(releaseVersion("0.1.0"), "0.1.0");
  });

  it("throws on an invalid version", () => {
    assert.throws(() => releaseVersion("not a version"));
  });
});

describe("isUnversioned", () => {
  it("is true only for the exact 0.0.0", () => {
    assert.equal(isUnversioned("0.0.0"), true);
    assert.equal(isUnversioned("0.0.0-snapshot-1"), false);
    assert.equal(isUnversioned("0.1.0"), false);
  });
});

describe("checkPluginEngines", () => {
  it("accepts matching releases and snapshots of them", () => {
    assert.deepEqual(checkPluginEngines(engines, { core: "0.1.0", sdk: "0.1.0" }), []);
    assert.deepEqual(
      checkPluginEngines(engines, { core: "0.1.0-snapshot-x", sdk: "0.1.5-snapshot-y" }),
      [],
    );
  });

  it("rejects a snapshot of the next minor and a 0.0.0 prerelease", () => {
    assert.deepEqual(checkPluginEngines(engines, { core: "0.2.0-snapshot-x" }), [
      { field: "core", range: "^0.1.0", version: "0.2.0-snapshot-x" },
    ]);
    assert.deepEqual(checkPluginEngines(engines, { core: "0.0.0-snapshot-x" }), [
      { field: "core", range: "^0.1.0", version: "0.0.0-snapshot-x" },
    ]);
  });

  it("lets the wildcard match any version, including a snapshot", () => {
    assert.deepEqual(
      checkPluginEngines({ core: "*", sdk: "*" }, { core: "0.2.0-snapshot-x", sdk: "9.0.0" }),
      [],
    );
  });

  it("reports each mismatched field with its range and version", () => {
    assert.deepEqual(
      checkPluginEngines({ core: "^0.2.0", sdk: ">=0.3.0" }, { core: "0.1.0", sdk: "0.1.0" }),
      [
        { field: "core", range: "^0.2.0", version: "0.1.0" },
        { field: "sdk", range: ">=0.3.0", version: "0.1.0" },
      ],
    );
  });

  it("checks only the fields it is given a version for", () => {
    assert.deepEqual(checkPluginEngines({ core: "^99.0.0", sdk: "^0.1.0" }, { sdk: "0.1.0" }), []);
    assert.deepEqual(checkPluginEngines({ core: "^0.1.0", sdk: "^99.0.0" }, { core: "0.1.0" }), []);
  });
});
