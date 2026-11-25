import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SYSTEM_PREFERENCE_KEYS,
  type UpdateStatus,
  type UserPreferences,
  defaultUserPreferences,
} from "@abinest/contracts";

import { isUpdateBannerVisible } from "../../src/lib/update-banner.ts";

const KEY = SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion;

function status(overrides: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    status: "available",
    current: "1.3.2",
    latest: "1.4.0",
    releaseUrl: "https://github.com/abinest/abinest/releases/tag/1.4.0",
    checkedAt: "2026-11-25T08:00:00.000Z",
    ...overrides,
  };
}

function dismissed(version: string | null): UserPreferences {
  return { ...defaultUserPreferences, [KEY]: version };
}

describe("isUpdateBannerVisible", () => {
  it("shows an available update that is not dismissed", () => {
    assert.equal(isUpdateBannerVisible(status(), dismissed(null)), true);
  });

  it("hides the version the admin dismissed", () => {
    assert.equal(isUpdateBannerVisible(status(), dismissed("1.4.0")), false);
  });

  it("shows a newer release after a dismissal", () => {
    assert.equal(isUpdateBannerVisible(status({ latest: "1.4.1" }), dismissed("1.4.0")), true);
  });

  it("hides current and unknown statuses", () => {
    assert.equal(isUpdateBannerVisible(status({ status: "current" }), dismissed(null)), false);
    assert.equal(
      isUpdateBannerVisible(
        status({ status: "unknown", latest: null, releaseUrl: null, checkedAt: null }),
        dismissed(null),
      ),
      false,
    );
  });

  it("hides while either query is loading or failed", () => {
    assert.equal(isUpdateBannerVisible(undefined, dismissed(null)), false);
    assert.equal(isUpdateBannerVisible(status(), undefined), false);
  });
});
