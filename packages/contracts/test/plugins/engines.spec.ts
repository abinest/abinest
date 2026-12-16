import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  checkEngineRange,
  declaredEngineRange,
  engineLowerBound,
  engineRangeHasUpperBound,
  lowerBoundNewerThan,
  PLUGIN_ENGINES_ABINEST_SINCE,
  PLUGIN_MIN_SUPPORTED_VERSION,
  releaseVersion,
  startsBelowAbinestKeyVersion,
  startsBelowMinSupportedVersion,
} from "../../src/plugins/engines";

const belowMinSupported = { reason: "below-min-supported", minVersion: "0.2.0" };

describe("declaredEngineRange", () => {
  it("reads engines.abinest", () => {
    assert.deepEqual(declaredEngineRange({ abinest: ">=0.3.0" }), {
      field: "abinest",
      range: ">=0.3.0",
    });
  });

  it("reads engines.core in the deprecated form", () => {
    assert.deepEqual(declaredEngineRange({ core: "^0.2.0", sdk: "^0.2.0" }), {
      field: "core",
      range: "^0.2.0",
    });
  });

  it("ignores engines.sdk", () => {
    assert.deepEqual(declaredEngineRange({ core: "^0.2.0", sdk: ">=99.0.0" }), {
      field: "core",
      range: "^0.2.0",
    });
  });

  it("throws without abinest and core", () => {
    assert.throws(() => declaredEngineRange({ sdk: "^0.2.0" }));
  });
});

describe("startsBelowAbinestKeyVersion", () => {
  it("compares with 0.3.0", () => {
    assert.equal(PLUGIN_ENGINES_ABINEST_SINCE, "0.3.0");
  });

  it("is true for a lower bound below 0.3.0 or a range that matches no version", () => {
    for (const range of ["^0.2.0", ">=0.2.9", ">=0.2.0 <1.0.0", "*", ">1.0.0 <0.5.0"]) {
      assert.equal(startsBelowAbinestKeyVersion(range), true, range);
    }
  });

  it("is false for a lower bound at 0.3.0, including a prerelease of it", () => {
    for (const range of [">=0.3.0", "^0.3.0", ">=0.3.0-beta.1"]) {
      assert.equal(startsBelowAbinestKeyVersion(range), false, range);
    }
  });

  it("is false for a lower bound above 0.3.0", () => {
    for (const range of [">0.3.0", "^0.4.0", ">=1.0.0"]) {
      assert.equal(startsBelowAbinestKeyVersion(range), false, range);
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

describe("startsBelowMinSupportedVersion", () => {
  it("is true for a lower bound below the minimum supported version or a range that matches no version", () => {
    for (const range of ["^0.1.0", "*", ">1.0.0 <0.5.0"]) {
      assert.equal(startsBelowMinSupportedVersion(range), true, range);
    }
  });

  it("is false from the minimum supported version on", () => {
    for (const range of ["^0.2.0", ">=0.3.0"]) {
      assert.equal(startsBelowMinSupportedVersion(range), false, range);
    }
  });
});

describe("lowerBoundNewerThan", () => {
  it("returns the lower bound only when it is newer than the release part", () => {
    assert.equal(lowerBoundNewerThan(">=0.3.0", "0.2.0"), "0.3.0");
    assert.equal(lowerBoundNewerThan(">=0.3.0", "0.3.0-rc.1"), null);
    assert.equal(lowerBoundNewerThan("^0.2.0", "0.3.0"), null);
    assert.equal(lowerBoundNewerThan(">1.0.0 <0.5.0", "0.3.0"), null);
  });
});

describe("checkEngineRange", () => {
  it("uses 0.2.0 as the minimum supported version", () => {
    assert.equal(PLUGIN_MIN_SUPPORTED_VERSION, "0.2.0");
  });

  it("accepts a caret range on a later minor", () => {
    assert.equal(checkEngineRange("^0.2.0", "0.3.0"), null);
  });

  it("accepts a lower bound equal to the version", () => {
    assert.equal(checkEngineRange(">=0.3.0", "0.3.0"), null);
  });

  it("rejects a lower bound below the minimum supported version for every version", () => {
    for (const range of ["^0.1.0", "*", "<1.0.0", ">=0.1.0"]) {
      for (const version of ["0.2.0", "0.3.0", "9.0.0"]) {
        assert.deepEqual(
          checkEngineRange(range, version),
          belowMinSupported,
          `${range} on ${version}`,
        );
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

  it("rejects a range that matches no version as below the minimum supported version", () => {
    assert.deepEqual(checkEngineRange(">1.0.0 <0.5.0", "0.3.0"), belowMinSupported);
  });

  it("takes the lowest alternative", () => {
    assert.equal(checkEngineRange("^0.2.0 || ^1.0.0", "0.3.0"), null);
    assert.deepEqual(checkEngineRange("^0.1.0 || ^0.2.0", "0.3.0"), belowMinSupported);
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
