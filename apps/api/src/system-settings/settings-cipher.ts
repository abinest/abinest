import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { AppConfigService } from "../config/app-config.service";

import { type DecryptedSecret, type EncryptedSecret } from "./system-settings.types";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

const encryptedSecretSchema = z.object({
  $enc: z.object({
    v: z.literal(1),
    kid: z.string().min(1),
    iv: z.string().min(1),
    tag: z.string().min(1),
    ct: z.string(),
  }),
});

@Injectable()
export class SettingsCipher {
  private readonly key: Buffer;
  private readonly kid: string;

  constructor(config: AppConfigService) {
    this.key = config.deriveKey("system-settings");
    this.kid = createHash("sha256").update(this.key).digest("hex").slice(0, 8);
  }

  encrypt(plaintext: string): EncryptedSecret {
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

  /** Never throws: another key or a tampered value reads as `unreadable`. */
  decrypt(value: unknown): DecryptedSecret {
    const parsed = encryptedSecretSchema.safeParse(value);
    if (!parsed.success || parsed.data.$enc.kid !== this.kid) {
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
