import { createCsrfToken, verifyCsrfPair } from "../../src/auth/csrf";

describe("csrf", () => {
  const secret = "x".repeat(32);

  it("accepts a matching signed cookie and header", () => {
    const token = createCsrfToken(secret);
    expect(verifyCsrfPair(secret, token, token)).toBe(true);
  });

  it("rejects a missing header", () => {
    const token = createCsrfToken(secret);
    expect(verifyCsrfPair(secret, token, undefined)).toBe(false);
  });

  it("rejects a mismatched header", () => {
    const token = createCsrfToken(secret);
    expect(verifyCsrfPair(secret, token, `${token}x`)).toBe(false);
  });

  it("rejects a tampered cookie", () => {
    const token = createCsrfToken(secret);
    const [nonce] = token.split(".");
    expect(verifyCsrfPair(secret, `${nonce}.deadbeef`, `${nonce}.deadbeef`)).toBe(false);
  });
});
