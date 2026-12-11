import { hkdfSync } from "node:crypto";

import { deriveSecretKey, type SecretPurpose } from "../../src/config/derive-key";

const secret = "x".repeat(32);
const purposes: SecretPurpose[] = [
  "csrf",
  "search-cursor",
  "email-code",
  "system-settings",
  "rate-limit",
];

describe("deriveSecretKey", () => {
  it("gives every purpose its own 32-byte key", () => {
    const keys = purposes.map((purpose) => deriveSecretKey(secret, purpose));

    expect(keys.every((key) => key.length === 32)).toBe(true);
    expect(new Set(keys.map((key) => key.toString("hex"))).size).toBe(purposes.length);
  });

  it("gives the same key for the same secret and purpose", () => {
    expect(deriveSecretKey(secret, "csrf")).toEqual(deriveSecretKey(secret, "csrf"));
  });

  it("gives another key for another secret", () => {
    expect(deriveSecretKey("y".repeat(32), "csrf")).not.toEqual(deriveSecretKey(secret, "csrf"));
  });

  it("keeps the derivation of stored secret settings", () => {
    const expected = Buffer.from(
      hkdfSync("sha256", secret, Buffer.alloc(0), "abinest/system-settings/v1", 32),
    );

    expect(deriveSecretKey(secret, "system-settings")).toEqual(expected);
  });
});
