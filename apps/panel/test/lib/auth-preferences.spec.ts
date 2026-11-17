import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  APPEARANCE_PREFERENCE_KEYS,
  NOTIFICATION_PREFERENCE_KEYS,
  defaultUserPreferences,
  publicUserSchema,
  userPreferencesSchema,
} from "@abinest/contracts";

describe("preference keys", () => {
  it("parses the key document and keeps it off the public user", () => {
    const parsed = userPreferencesSchema.parse(defaultUserPreferences);
    assert.equal(parsed[NOTIFICATION_PREFERENCE_KEYS.soundMode], "ALL");
    assert.equal(parsed[NOTIFICATION_PREFERENCE_KEYS.soundId], "pop");
    assert.equal(parsed[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId], "pop");
    assert.equal(parsed[APPEARANCE_PREFERENCE_KEYS.theme], null);
    assert.equal(parsed[APPEARANCE_PREFERENCE_KEYS.locale], null);

    const silent = userPreferencesSchema.parse({
      ...defaultUserPreferences,
      [NOTIFICATION_PREFERENCE_KEYS.soundMode]: "SILENT",
      [NOTIFICATION_PREFERENCE_KEYS.soundId]: "bounce",
      [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: "glass",
    });
    assert.equal(silent[NOTIFICATION_PREFERENCE_KEYS.soundMode], "SILENT");
    assert.equal(silent[NOTIFICATION_PREFERENCE_KEYS.soundId], "bounce");
    assert.equal(silent[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId], "glass");

    const me = publicUserSchema.parse({
      id: "user-1",
      email: "ada@example.com",
      name: "Ada",
      role: "USER",
      preferences: defaultUserPreferences,
    });
    assert.equal("preferences" in me, false);
  });
});
