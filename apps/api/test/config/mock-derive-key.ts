import { deriveSecretKey, type SecretPurpose } from "../../src/config/derive-key";

export const mockDeriveKey = (secret: string) => (purpose: SecretPurpose) =>
  deriveSecretKey(secret, purpose);
