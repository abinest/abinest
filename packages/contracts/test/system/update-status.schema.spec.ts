import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { stableVersionSchema, updateStatusSchema } from "../../src/system/update-status.schema";

describe("stableVersionSchema", () => {
  it("accepts stable X.Y.Z versions", () => {
    for (const version of ["1.4.0", "0.1.0", "10.20.30"]) {
      assert.equal(stableVersionSchema.safeParse(version).success, true, version);
    }
  });

  it("rejects prefixed, partial, zero-padded and prerelease versions", () => {
    for (const version of [
      "v1.4.0",
      "1.4",
      "01.4.0",
      "1.04.0",
      "1.4.0-rc.1",
      "1.4.0+build.1",
      "",
    ]) {
      assert.equal(stableVersionSchema.safeParse(version).success, false, version);
    }
  });
});

describe("updateStatusSchema", () => {
  it("accepts an available status with release fields", () => {
    const parsed = updateStatusSchema.safeParse({
      status: "available",
      current: "1.3.2",
      latest: "1.4.0",
      releaseUrl: "https://github.com/abinest/abinest/releases/tag/1.4.0",
      checkedAt: "2026-11-25T08:00:00.000Z",
    });
    assert.equal(parsed.success, true);
  });

  it("accepts an unknown status with a snapshot current and null release fields", () => {
    const parsed = updateStatusSchema.safeParse({
      status: "unknown",
      current: "0.2.0-snapshot-20261125",
      latest: null,
      releaseUrl: null,
      checkedAt: null,
    });
    assert.equal(parsed.success, true);
  });

  it("rejects unknown status values and extra fields", () => {
    const base = {
      status: "current",
      current: "1.4.0",
      latest: "1.4.0",
      releaseUrl: "https://github.com/abinest/abinest/releases/tag/1.4.0",
      checkedAt: "2026-11-25T08:00:00.000Z",
    };
    assert.equal(updateStatusSchema.safeParse({ ...base, status: "outdated" }).success, false);
    assert.equal(updateStatusSchema.safeParse({ ...base, notes: "x" }).success, false);
  });
});
