import { Logger } from "@nestjs/common";
import * as argon2 from "argon2";

import { type AppConfigService } from "../../src/config/app-config.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { SystemAdminSeed } from "../../src/seed/system-admin.seed";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const password = "password-123";

describe("SystemAdminSeed", () => {
  const prisma = {
    user: {
      count: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const config = {
    adminEmail: "Admin@Example.com" as string | undefined,
    adminPassword: password as string | undefined,
  };

  const seed = new SystemAdminSeed(
    prisma as unknown as PrismaService,
    config as unknown as AppConfigService,
  );

  let logSpy: jest.SpiedFunction<Logger["log"]>;

  beforeEach(() => {
    jest.clearAllMocks();
    config.adminEmail = "Admin@Example.com";
    config.adminPassword = password;
    logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("creates one admin when the user table is empty", async () => {
    const created: { data: Record<string, unknown> } = { data: {} };
    prisma.user.count.mockResolvedValue(0);
    prisma.user.create.mockImplementation((input: unknown) => {
      if (!isCreateCall(input)) {
        throw new Error("expected user.create to be called with data");
      }
      created.data = input.data;
      return Promise.resolve({ id: "admin" });
    });

    await seed.run();

    expect(created.data).toMatchObject({
      email: "admin@example.com",
      role: "ADMIN",
      emailVerified: true,
      name: null,
    });
    const passwordHash = created.data.passwordHash;
    expect(typeof passwordHash).toBe("string");
    expect(passwordHash).not.toBe(password);
    await expect(argon2.verify(String(passwordHash), password)).resolves.toBe(true);
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { role: { in: ["USER", "ADMIN"] } },
    });
    expect(loggedText()).toContain("admin@example.com");
    expect(loggedText()).not.toContain(password);
  });

  it("creates an admin when the only users are BOT", async () => {
    prisma.user.count.mockResolvedValue(0);
    prisma.user.create.mockResolvedValue({ id: "admin" });

    await seed.run();

    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { role: { in: ["USER", "ADMIN"] } },
    });
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it("does not write when a user already exists", async () => {
    prisma.user.count.mockResolvedValue(1);

    await seed.run();

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("fails startup when the table is empty and credentials are missing", async () => {
    prisma.user.count.mockResolvedValue(0);
    config.adminEmail = undefined;
    config.adminPassword = undefined;

    await expect(seed.run()).rejects.toThrow(/ADMIN_EMAIL and ADMIN_PASSWORD are required/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("fails startup when only BOT users exist and credentials are missing", async () => {
    prisma.user.count.mockResolvedValue(0);
    config.adminEmail = undefined;
    config.adminPassword = undefined;

    await expect(seed.run()).rejects.toThrow(/ADMIN_EMAIL and ADMIN_PASSWORD are required/);
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { role: { in: ["USER", "ADMIN"] } },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("succeeds when a concurrent create already stored the same email", async () => {
    prisma.user.count.mockResolvedValue(0);
    prisma.user.create.mockRejectedValue(uniqueConstraintError());
    prisma.user.findUnique.mockResolvedValue({ id: "existing", email: "admin@example.com" });

    await expect(seed.run()).resolves.toBeUndefined();
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: "admin@example.com" } });
  });

  it("rethrows a unique violation when that email was not stored", async () => {
    prisma.user.count.mockResolvedValue(0);
    const error = uniqueConstraintError();
    prisma.user.create.mockRejectedValue(error);
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(seed.run()).rejects.toBe(error);
  });

  function loggedText(): string {
    return logSpy.mock.calls.map((call) => call.map(String).join(" ")).join(" ");
  }
});

function uniqueConstraintError(): Error {
  return Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
}

function isCreateCall(value: unknown): value is { data: { passwordHash: string; email: string } } {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }
  const data = value.data;
  return (
    typeof data === "object" &&
    data !== null &&
    "passwordHash" in data &&
    typeof data.passwordHash === "string" &&
    "email" in data &&
    typeof data.email === "string"
  );
}
