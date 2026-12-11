import { hkdfSync } from "node:crypto";

export type SecretPurpose =
  "csrf" | "search-cursor" | "email-code" | "system-settings" | "rate-limit";

// The info label is part of the stored format: changing it invalidates every value made under it.
export function deriveSecretKey(secret: string, purpose: SecretPurpose): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), `abinest/${purpose}/v1`, 32));
}
