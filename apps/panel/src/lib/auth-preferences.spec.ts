import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defaultNotificationPreferences, publicUserSchema } from "@app/contracts";

const me = {
  id: "user-1",
  email: "ada@example.com",
  name: "Ada",
  role: "USER" as const,
  preferences: defaultNotificationPreferences,
};

describe("public user preferences", () => {
  it("parses me defaults and a patched silent bag", () => {
    const parsed = publicUserSchema.parse(me);
    assert.equal(parsed.preferences.notificationSound, "ALL");
    assert.equal(parsed.preferences.notificationSoundId, "pop");
    assert.equal(parsed.preferences.mentionSoundId, "pop");

    const silent = publicUserSchema.parse({
      ...me,
      preferences: {
        notificationSound: "SILENT",
        notificationSoundId: "bounce",
        mentionSoundId: "glass",
      },
    });
    assert.equal(silent.preferences.notificationSound, "SILENT");
    assert.equal(silent.preferences.notificationSoundId, "bounce");
    assert.equal(silent.preferences.mentionSoundId, "glass");
  });
});
