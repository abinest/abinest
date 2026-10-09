import { validateEnv } from "./env.schema";

const baseEnv = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/dbname",
  JWT_ACCESS_SECRET: "x".repeat(32),
};

describe("validateEnv admin bootstrap", () => {
  it("accepts both admin variables unset, including empty strings", () => {
    const env = validateEnv({ ...baseEnv, ADMIN_EMAIL: "", ADMIN_PASSWORD: "" });

    expect(env.ADMIN_EMAIL).toBeUndefined();
    expect(env.ADMIN_PASSWORD).toBeUndefined();
  });

  it("rejects when only one admin variable is set", () => {
    expect(() => validateEnv({ ...baseEnv, ADMIN_EMAIL: "admin@example.com" })).toThrow(
      /ADMIN_PASSWORD is required when ADMIN_EMAIL is set/,
    );
    expect(() => validateEnv({ ...baseEnv, ADMIN_PASSWORD: "password-123" })).toThrow(
      /ADMIN_EMAIL is required when ADMIN_PASSWORD is set/,
    );
  });

  it("rejects an invalid admin email", () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "not-an-email",
        ADMIN_PASSWORD: "password-123",
      }),
    ).toThrow(/Invalid environment variables/);
  });

  it("rejects an admin password outside 8 to 128 characters", () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "short",
      }),
    ).toThrow(/Invalid environment variables/);

    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "p".repeat(129),
      }),
    ).toThrow(/Invalid environment variables/);
  });

  it("parses a valid admin email and password", () => {
    const env = validateEnv({
      ...baseEnv,
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "password-123",
    });

    expect(env.ADMIN_EMAIL).toBe("admin@example.com");
    expect(env.ADMIN_PASSWORD).toBe("password-123");
  });
});
