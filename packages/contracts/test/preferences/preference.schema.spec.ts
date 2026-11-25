import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PREFERENCE_KEYS,
  SYSTEM_PREFERENCE_KEYS,
  defaultUserPreferences,
  updatePreferencesSchema,
  userPreferencesSchema,
} from "../../src/preferences/preference.schema";

const KEY = SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion;

describe("dismissed update version preference", () => {
  it("is a known key that defaults to null", () => {
    assert.equal(KEY, "system.dismissedUpdateVersion");
    assert.ok((PREFERENCE_KEYS as readonly string[]).includes(KEY));
    assert.equal(defaultUserPreferences[KEY], null);
    assert.deepEqual(userPreferencesSchema.parse(defaultUserPreferences), defaultUserPreferences);
  });

  it("accepts a stored stable version in the document", () => {
    const parsed = userPreferencesSchema.parse({ ...defaultUserPreferences, [KEY]: "1.4.0" });
    assert.equal(parsed[KEY], "1.4.0");
  });

  it("accepts a patch with only that key", () => {
    assert.deepEqual(updatePreferencesSchema.parse({ [KEY]: "1.4.0" }), { [KEY]: "1.4.0" });
  });

  it("rejects non-version, prerelease and null patch values", () => {
    for (const value of ["latest", "1.4.0-rc.1", "v1.4.0", null, 42]) {
      assert.equal(
        updatePreferencesSchema.safeParse({ [KEY]: value }).success,
        false,
        String(value),
      );
    }
  });
});
