import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  confirmEmailVerificationSchema,
  confirmPasswordResetSchema,
  publicUserSchema,
  requestPasswordResetSchema,
} from "../../src/auth/auth.schema";

describe("email verification confirm body", () => {
  const accepts = (code: unknown) => confirmEmailVerificationSchema.safeParse({ code }).success;

  it("takes exactly six digits", () => {
    assert.equal(accepts("123456"), true);
    assert.equal(accepts("000000"), true);
    assert.equal(accepts("12345"), false);
    assert.equal(accepts("1234567"), false);
    assert.equal(accepts("12345a"), false);
    assert.equal(accepts(" 12345"), false);
    assert.equal(accepts(123456), false);
  });
});

describe("password reset bodies", () => {
  it("request takes only an email", () => {
    assert.equal(requestPasswordResetSchema.safeParse({ email: "ali@acme.com" }).success, true);
    assert.equal(requestPasswordResetSchema.safeParse({ email: "ali" }).success, false);
    assert.equal(requestPasswordResetSchema.safeParse({}).success, false);
  });

  it("confirm takes email, a six digit code and a password within the change-password bounds", () => {
    const body = { email: "ali@acme.com", code: "123456", newPassword: "long-enough" };
    const accepts = (extra: Record<string, unknown>) =>
      confirmPasswordResetSchema.safeParse({ ...body, ...extra }).success;

    assert.equal(accepts({}), true);
    assert.equal(accepts({ code: "12345" }), false);
    assert.equal(accepts({ newPassword: "short" }), false);
    assert.equal(accepts({ newPassword: "a".repeat(128) }), true);
    assert.equal(accepts({ newPassword: "a".repeat(129) }), false);
    assert.equal(accepts({ email: "nope" }), false);
  });
});

describe("public user", () => {
  it("carries emailVerificationPending as an optional boolean", () => {
    const user = { id: "u1", email: "ali@acme.com", role: "USER" };
    assert.equal(publicUserSchema.safeParse(user).success, true);
    assert.equal(
      publicUserSchema.safeParse({ ...user, emailVerificationPending: true }).success,
      true,
    );
    assert.equal(
      publicUserSchema.safeParse({ ...user, emailVerificationPending: "yes" }).success,
      false,
    );
  });
});
