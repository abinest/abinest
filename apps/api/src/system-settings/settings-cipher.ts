import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

import { ErrorCode } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";

import { type DecryptedSecret, type EncryptedSecret } from "./system-settings.types";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
// Bumping the info string invalidates every stored secret; only change it with a codec version bump.
const HKDF_INFO = "abinest/system-settings/v1";

const encryptedSecretSchema = z.object({
  $enc: z.object({
    v: z.literal(1),
    kid: z.string().min(1),
    iv: z.string().min(1),
    tag: z.string().min(1),
    ct: z.string(),
  }),
});

/** Encrypts secret settings with a key derived from `SETTINGS_ENCRYPTION_KEY` (design D6). */
@Injectable()
export class SettingsCipher {
  private readonly key?: Buffer;
  private readonly kid?: string;

  constructor(config: AppConfigService) {
    const raw = config.settingsEncryptionKey;
    if (raw) {
      this.key = Buffer.from(hkdfSync("sha256", raw, Buffer.alloc(0), HKDF_INFO, 32));
      this.kid = createHash("sha256").update(this.key).digest("hex").slice(0, 8);
    }
  }

  get writable(): boolean {
    return this.key !== undefined;
  }

  encrypt(plaintext: string): EncryptedSecret {
    if (!this.key || !this.kid) {
      throw new AppException(ErrorCode.SETTINGS_SECRET_KEY_MISSING, {
        detail: "Set SETTINGS_ENCRYPTION_KEY on the server to store secret settings.",
      });
    }
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return {
      $enc: {
        v: 1,
        kid: this.kid,
        iv: iv.toString("base64"),
        tag: cipher.getAuthTag().toString("base64"),
        ct: ct.toString("base64"),
      },
    };
  }

  isEncrypted(value: unknown): value is EncryptedSecret {
    return encryptedSecretSchema.safeParse(value).success;
  }

  /** Never throws: a missing key, another key, or a tampered value all read as `unreadable`. */
  decrypt(value: unknown): DecryptedSecret {
    const parsed = encryptedSecretSchema.safeParse(value);
    if (!parsed.success || !this.key || parsed.data.$enc.kid !== this.kid) {
      return { state: "unreadable" };
    }
    try {
      const { iv, tag, ct } = parsed.data.$enc;
      const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(iv, "base64"));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(ct, "base64")),
        decipher.final(),
      ]).toString("utf8");
      return { state: "set", value: plaintext };
    } catch {
      return { state: "unreadable" };
    }
  }
}
