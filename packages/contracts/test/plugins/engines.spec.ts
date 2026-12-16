import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  checkEngineRange,
  engineLowerBound,
  engineRangeHasUpperBound,
  PLUGIN_ENGINES_FLOOR,
  releaseVersion,
} from "../../src/plugins/engines";

const belowFloor = { reason: "below-floor", floor: "0.2.0" };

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

describe("engineLowerBound", () => {
  it("is the release part of the lowest matching version", () => {
    assert.equal(engineLowerBound("^0.2.0"), "0.2.0");
    assert.equal(engineLowerBound(">0.2.0"), "0.2.1");
    assert.equal(engineLowerBound(">=0.3.0-beta.1"), "0.3.0");
    assert.equal(engineLowerBound("*"), "0.0.0");
  });

  it("is null for a range that matches no version", () => {
    assert.equal(engineLowerBound(">1.0.0 <0.5.0"), null);
  });
});

describe("checkEngineRange", () => {
  it("uses 0.2.0 as the floor", () => {
    assert.equal(PLUGIN_ENGINES_FLOOR, "0.2.0");
  });

  it("accepts a caret range on a later minor", () => {
    assert.equal(checkEngineRange("^0.2.0", "0.3.0"), null);
  });

  it("accepts a lower bound equal to the version", () => {
    assert.equal(checkEngineRange(">=0.3.0", "0.3.0"), null);
  });

  it("rejects a lower bound below the floor for every version", () => {
    for (const range of ["^0.1.0", "*", "<1.0.0", ">=0.1.0"]) {
      for (const version of ["0.2.0", "0.3.0", "9.0.0"]) {
        assert.deepEqual(checkEngineRange(range, version), belowFloor, `${range} on ${version}`);
      }
    }
  });

  it("rejects a lower bound newer than the version", () => {
    assert.deepEqual(checkEngineRange(">=0.4.0", "0.3.0"), {
      reason: "newer-than-host",
      lowerBound: "0.4.0",
      version: "0.3.0",
    });
  });

  it("rejects a range that matches no version as below the floor", () => {
    assert.deepEqual(checkEngineRange(">1.0.0 <0.5.0", "0.3.0"), belowFloor);
  });

  it("takes the lowest alternative", () => {
    assert.equal(checkEngineRange("^0.2.0 || ^1.0.0", "0.3.0"), null);
    assert.deepEqual(checkEngineRange("^0.1.0 || ^0.2.0", "0.3.0"), belowFloor);
  });

  it("ignores prerelease parts of the range and the version", () => {
    assert.equal(checkEngineRange(">=0.3.0-beta.1", "0.3.0-rc.2"), null);
  });
});

describe("engineRangeHasUpperBound", () => {
  it("is true when every alternative is bounded", () => {
    for (const range of ["^0.2.0", ">=0.2.0 <1.0.0"]) {
      assert.equal(engineRangeHasUpperBound(range), true, range);
    }
  });

  it("is false when an alternative is open-ended", () => {
    for (const range of ["*", ">=0.2.0", "^0.2.0 || >=1.0.0"]) {
      assert.equal(engineRangeHasUpperBound(range), false, range);
    }
  });
});
