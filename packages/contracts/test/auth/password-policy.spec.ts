import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publicUserSchema } from "../../src/auth/auth.schema";
import {
  evaluatePasswordPolicy,
  type PasswordComplexity,
} from "../../src/auth/password-policy.schema";

const defaults: PasswordComplexity = {
  minLength: 8,
  requireUppercase: false,
  requireLowercase: false,
  requireDigit: false,
  requireSymbol: false,
};

describe("evaluatePasswordPolicy", () => {
  it("passes the default rules for an 8 character password", () => {
    assert.deepEqual(evaluatePasswordPolicy(defaults, "password1"), []);
  });

  it("fails minLength below the configured length", () => {
    assert.deepEqual(evaluatePasswordPolicy({ ...defaults, minLength: 12 }, "a".repeat(11)), [
      "minLength",
    ]);
    assert.deepEqual(evaluatePasswordPolicy({ ...defaults, minLength: 12 }, "a".repeat(12)), []);
  });

  it("reports every enabled class that is missing", () => {
    const rules = { ...defaults, requireUppercase: true, requireSymbol: true };
    assert.deepEqual(evaluatePasswordPolicy(rules, "password1"), ["uppercase", "symbol"]);
  });

  it("ignores classes that are not required", () => {
    assert.deepEqual(evaluatePasswordPolicy(defaults, "PASSWORDS"), []);
  });

  it("requires a lowercase letter and a digit", () => {
    const rules = { ...defaults, requireLowercase: true, requireDigit: true };
    assert.deepEqual(evaluatePasswordPolicy(rules, "PASSWORDS"), ["lowercase", "digit"]);
    assert.deepEqual(evaluatePasswordPolicy(rules, "PASSWORDs1"), []);
  });

  it("tests letter case with Unicode", () => {
    const rules = { ...defaults, requireUppercase: true, requireLowercase: true };
    assert.deepEqual(evaluatePasswordPolicy(rules, "İstanbulşehir"), []);
    assert.deepEqual(evaluatePasswordPolicy(rules, "çalışkanlık"), ["uppercase"]);
  });

  it("treats a symbol as anything but a letter, digit or whitespace", () => {
    const rules = { ...defaults, requireSymbol: true };
    assert.deepEqual(evaluatePasswordPolicy(rules, "pass word1"), ["symbol"]);
    assert.deepEqual(evaluatePasswordPolicy(rules, "pass_word1"), []);
    assert.deepEqual(evaluatePasswordPolicy(rules, "şifre-12345"), []);
    assert.deepEqual(evaluatePasswordPolicy(rules, "şifre12345"), ["symbol"]);
  });
});

describe("public user", () => {
  const user = { id: "u1", email: "ali@acme.com", role: "USER" };

  it("accepts a nullable passwordExpiresAt", () => {
    assert.equal(publicUserSchema.safeParse(user).success, true);
    assert.equal(publicUserSchema.safeParse({ ...user, passwordExpiresAt: null }).success, true);
    assert.equal(
      publicUserSchema.safeParse({ ...user, passwordExpiresAt: "2027-03-02T00:00:00.000Z" })
        .success,
      true,
    );
  });
});
