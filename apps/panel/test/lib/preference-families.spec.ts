import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SYSTEM_PREFERENCE_KEYS, defaultUserPreferences } from "@abinest/contracts";

import { familyOf, preferenceFamilyIds } from "../../src/lib/preference-families.ts";

describe("preferenceFamilyIds", () => {
  it("orders appearance before notifications", () => {
    assert.deepEqual(preferenceFamilyIds(Object.keys(defaultUserPreferences)), [
      "appearance",
      "notifications",
    ]);
  });

  it("never turns an admin's system key into a section", () => {
    const adminDocument = {
      ...defaultUserPreferences,
      [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: "1.4.0",
    };

    assert.deepEqual(preferenceFamilyIds(Object.keys(adminDocument)), [
      "appearance",
      "notifications",
    ]);
  });

  it("keeps unknown families after the known ones", () => {
    assert.deepEqual(preferenceFamilyIds(["other.key", "notifications.soundMode"]), [
      "notifications",
      "other",
    ]);
  });
});

describe("familyOf", () => {
  it("takes the segment before the first dot", () => {
    assert.equal(familyOf("notifications.soundMode"), "notifications");
    assert.equal(familyOf("plain"), "plain");
  });
});
