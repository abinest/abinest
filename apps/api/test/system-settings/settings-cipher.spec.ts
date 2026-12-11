import { type AppConfigService } from "../../src/config/app-config.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { mockDeriveKey } from "../config/mock-derive-key";

function cipherWith(secret: string): SettingsCipher {
  // Only the key derivation is read by the cipher.
  return new SettingsCipher({ deriveKey: mockDeriveKey(secret) } as AppConfigService);
}

const KEY_A = "a".repeat(32);
const KEY_B = "b".repeat(32);

describe("SettingsCipher", () => {
  it("round-trips a secret", () => {
    const cipher = cipherWith(KEY_A);
    const stored = cipher.encrypt("hunter2-long");

    expect(cipher.isEncrypted(stored)).toBe(true);
    expect(cipher.decrypt(stored)).toEqual({ state: "set", value: "hunter2-long" });
  });

  it("never stores the plaintext and uses a fresh IV per write", () => {
    const cipher = cipherWith(KEY_A);
    const first = cipher.encrypt("hunter2-long");
    const second = cipher.encrypt("hunter2-long");

    expect(JSON.stringify(first)).not.toContain("hunter2-long");
    expect(first.$enc.iv).not.toBe(second.$enc.iv);
  });

  it("reads a secret stored under the same APP_SECRET after a restart", () => {
    const stored = cipherWith(KEY_A).encrypt("hunter2-long");

    expect(cipherWith(KEY_A).decrypt(stored)).toEqual({ state: "set", value: "hunter2-long" });
  });

  it("reads a secret from another key as unreadable", () => {
    const stored = cipherWith(KEY_A).encrypt("hunter2-long");

    expect(cipherWith(KEY_B).decrypt(stored)).toEqual({ state: "unreadable" });
  });

  it("reads a tampered secret as unreadable", () => {
    const cipher = cipherWith(KEY_A);
    const stored = cipher.encrypt("hunter2-long");
    const tampered = { $enc: { ...stored.$enc, tag: Buffer.alloc(16).toString("base64") } };

    expect(cipher.decrypt(tampered)).toEqual({ state: "unreadable" });
  });

  it("reads a value that is not an envelope as unreadable", () => {
    expect(cipherWith(KEY_A).decrypt("plain")).toEqual({ state: "unreadable" });
  });
});
