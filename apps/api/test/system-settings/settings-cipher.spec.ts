import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type AppConfigService } from "../../src/config/app-config.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";

function cipherWith(key: string | undefined): SettingsCipher {
  // Only the key getter is read by the cipher.
  return new SettingsCipher({ settingsEncryptionKey: key } as AppConfigService);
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

  it("reads anything when no key is configured as unreadable", () => {
    const stored = cipherWith(KEY_A).encrypt("hunter2-long");

    expect(cipherWith(undefined).decrypt(stored)).toEqual({ state: "unreadable" });
    expect(cipherWith(KEY_A).decrypt("plain")).toEqual({ state: "unreadable" });
  });

  it("refuses to encrypt without a key", () => {
    const cipher = cipherWith(undefined);

    expect(cipher.writable).toBe(false);
    try {
      cipher.encrypt("hunter2-long");
      throw new Error("expected encrypt to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe(ErrorCode.SETTINGS_SECRET_KEY_MISSING);
      expect((error as AppException).getStatus()).toBe(422);
    }
  });
});
