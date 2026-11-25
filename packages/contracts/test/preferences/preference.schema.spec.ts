import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PREFERENCE_KEYS,
  SYSTEM_PREFERENCE_KEYS,
  defaultUserPreferences,
  isSystemPreferenceKey,
  updatePreferencesSchema,
  userPreferencesSchema,
} from "../../src/preferences/preference.schema";

const KEY = SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion;

describe("system preference keys", () => {
  it("are recognised by prefix and kept out of the user key list", () => {
    assert.equal(KEY, "system.dismissedUpdateVersion");
    assert.equal(isSystemPreferenceKey(KEY), true);
    assert.equal(isSystemPreferenceKey("notifications.soundMode"), false);
    assert.equal(PREFERENCE_KEYS.some(isSystemPreferenceKey), false);
    assert.equal(KEY in defaultUserPreferences, false);
  });

  it("parse in the document with and without the key", () => {
    assert.deepEqual(userPreferencesSchema.parse(defaultUserPreferences), defaultUserPreferences);
    for (const value of ["1.4.0", null]) {
      const parsed = userPreferencesSchema.parse({ ...defaultUserPreferences, [KEY]: value });
      assert.equal(parsed[KEY], value);
    }
  });

  it("accept a patch with only the dismissed version", () => {
    assert.deepEqual(updatePreferencesSchema.parse({ [KEY]: "1.4.0" }), { [KEY]: "1.4.0" });
  });

  it("reject non-version, prerelease and null patch values", () => {
    for (const value of ["latest", "1.4.0-rc.1", "v1.4.0", null, 42]) {
      assert.equal(
        updatePreferencesSchema.safeParse({ [KEY]: value }).success,
        false,
        String(value),
      );
    }
  });
});
