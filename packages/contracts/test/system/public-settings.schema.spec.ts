import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publicSettingsSchema } from "../../src/system/public-settings.schema";

describe("public settings", () => {
  const settings = { appName: "Acme Chat", callsEnabled: false };

  it("accepts exactly the public fields", () => {
    assert.equal(publicSettingsSchema.safeParse(settings).success, true);
    for (const body of [
      {},
      { appName: "Acme Chat" },
      { callsEnabled: true },
      { ...settings, appName: "" },
      { ...settings, appName: "a".repeat(61) },
      { ...settings, callsEnabled: "false" },
      { ...settings, version: "1.2.3" },
    ]) {
      assert.equal(publicSettingsSchema.safeParse(body).success, false, JSON.stringify(body));
    }
  });
});
