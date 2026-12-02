import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publicSettingsSchema } from "../../src/system/public-settings.schema";

describe("public settings", () => {
  const uploadLimits = { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null };
  const access = {
    registration: "open",
    projectCreation: "everyone",
    maxJoinLinkDuration: "unlimited",
  };
  const passwordPolicy = {
    minLength: 8,
    requireUppercase: false,
    requireLowercase: false,
    requireDigit: false,
    requireSymbol: false,
  };
  const settings = {
    appName: "Acme Chat",
    callsEnabled: false,
    uploadLimits,
    access,
    passwordPolicy,
    passwordResetEnabled: false,
  };

  it("accepts exactly the public fields", () => {
    assert.equal(publicSettingsSchema.safeParse(settings).success, true);
    for (const body of [
      {},
      { appName: "Acme Chat", uploadLimits, access, passwordPolicy },
      { callsEnabled: true, uploadLimits, access, passwordPolicy },
      { appName: "Acme Chat", callsEnabled: false, access, passwordPolicy },
      { appName: "Acme Chat", callsEnabled: false, uploadLimits, passwordPolicy },
      { appName: "Acme Chat", callsEnabled: false, uploadLimits, access },
      { appName: "Acme Chat", callsEnabled: false, uploadLimits, access, passwordPolicy },
      { ...settings, passwordPolicy: { ...passwordPolicy, historyCount: 5 } },
      { ...settings, passwordPolicy: { ...passwordPolicy, expiryDays: 90 } },
      { ...settings, access: { ...access, allowedEmailDomains: null } },
      { ...settings, allowedEmailDomains: ["acme.com"] },
      { ...settings, uploadLimits: { ...uploadLimits, extra: 1 } },
      { ...settings, appName: "" },
      { ...settings, appName: "a".repeat(61) },
      { ...settings, callsEnabled: "false" },
      { ...settings, passwordResetEnabled: "false" },
      { ...settings, mail: { enabled: true } },
      { ...settings, version: "1.2.3" },
    ]) {
      assert.equal(publicSettingsSchema.safeParse(body).success, false, JSON.stringify(body));
    }
  });
});
