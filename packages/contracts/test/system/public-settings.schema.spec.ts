import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publicSettingsSchema } from "../../src/system/public-settings.schema";

describe("public settings", () => {
  const uploadLimits = { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null };
  const settings = { appName: "Acme Chat", callsEnabled: false, uploadLimits };

  it("accepts exactly the public fields", () => {
    assert.equal(publicSettingsSchema.safeParse(settings).success, true);
    for (const body of [
      {},
      { appName: "Acme Chat", uploadLimits },
      { callsEnabled: true, uploadLimits },
      { appName: "Acme Chat", callsEnabled: false },
      { ...settings, uploadLimits: { ...uploadLimits, extra: 1 } },
      { ...settings, appName: "" },
      { ...settings, appName: "a".repeat(61) },
      { ...settings, callsEnabled: "false" },
      { ...settings, version: "1.2.3" },
    ]) {
      assert.equal(publicSettingsSchema.safeParse(body).success, false, JSON.stringify(body));
    }
  });
});
