import { createCsrfToken, verifyCsrfPair } from "../../src/auth/csrf";
import { deriveSecretKey } from "../../src/config/derive-key";

describe("csrf", () => {
  const key = deriveSecretKey("x".repeat(32), "csrf");

  it("accepts a matching signed cookie and header", () => {
    const token = createCsrfToken(key);
    expect(verifyCsrfPair(key, token, token)).toBe(true);
  });

  it("rejects a missing header", () => {
    const token = createCsrfToken(key);
    expect(verifyCsrfPair(key, token, undefined)).toBe(false);
  });

  it("rejects a mismatched header", () => {
    const token = createCsrfToken(key);
    expect(verifyCsrfPair(key, token, `${token}x`)).toBe(false);
  });

  it("rejects a tampered cookie", () => {
    const token = createCsrfToken(key);
    const [nonce] = token.split(".");
    expect(verifyCsrfPair(key, `${nonce}.deadbeef`, `${nonce}.deadbeef`)).toBe(false);
  });
});
