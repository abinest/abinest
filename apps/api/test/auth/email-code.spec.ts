import { ErrorCode } from "@abinest/contracts";

import { generateEmailCode, hashEmailCode } from "../../src/auth/email-code";
import { EmailCodeService } from "../../src/auth/email-code.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { Prisma } from "../../src/generated/prisma/client";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("hashEmailCode", () => {
  it("binds the hash to the user, the purpose and the secret", () => {
    const key = deriveSecretKey("x".repeat(32), "email-code");
    const other = deriveSecretKey("y".repeat(32), "email-code");
    const base = hashEmailCode(key, "u1", "EMAIL_VERIFICATION", "123456");

    expect(hashEmailCode(key, "u1", "EMAIL_VERIFICATION", "123456")).toBe(base);
    expect(hashEmailCode(key, "u2", "EMAIL_VERIFICATION", "123456")).not.toBe(base);
    expect(hashEmailCode(key, "u1", "PASSWORD_RESET", "123456")).not.toBe(base);
    expect(hashEmailCode(other, "u1", "EMAIL_VERIFICATION", "123456")).not.toBe(base);
    expect(base).not.toContain("123456");
  });
});

describe("generateEmailCode", () => {
  it("is always six digits, keeping leading zeros", () => {
    for (let i = 0; i < 500; i += 1) {
      expect(generateEmailCode()).toMatch(/^\d{6}$/);
    }
  });
});

function setup(options: { user?: { email: string; role: string } | null; mailEnabled?: boolean }) {
  const user = options.user === undefined ? { email: "ali@acme.com", role: "USER" } : options.user;
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(user) },
    emailCode: { updateMany: jest.fn(), create: jest.fn() },
  };
  const mail = { enabled: options.mailEnabled ?? true, sendTemplate: jest.fn() };
  const service = new EmailCodeService(
    prisma as never,
    { deriveKey: mockDeriveKey("x".repeat(32)) } as never,
    mail as never,
  );
  return { service, prisma, mail };
}

function uniqueViolation(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "x" });
}

describe("EmailCodeService.issue", () => {
  it("stores a hashed code and emails the matching template", async () => {
    const { service, prisma, mail } = setup({});
    prisma.emailCode.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.issue("u1", "PASSWORD_RESET")).resolves.toBe(true);

    const created = prisma.emailCode.create.mock.calls[0][0].data;
    const sent = mail.sendTemplate.mock.calls[0][0];
    expect(sent).toMatchObject({ to: "ali@acme.com", template: "password-reset" });
    expect(sent.vars.code).toMatch(/^\d{6}$/);
    expect(created.codeHash).toBe(
      hashEmailCode(
        deriveSecretKey("x".repeat(32), "email-code"),
        "u1",
        "PASSWORD_RESET",
        sent.vars.code,
      ),
    );
    expect(JSON.stringify(created)).not.toContain(sent.vars.code);
  });

  it("replaces an older code in place without creating a row", async () => {
    const { service, prisma, mail } = setup({});
    prisma.emailCode.updateMany.mockResolvedValue({ count: 1 });

    await service.issue("u1", "EMAIL_VERIFICATION");

    expect(prisma.emailCode.create).not.toHaveBeenCalled();
    expect(mail.sendTemplate.mock.calls[0][0].template).toBe("email-verification");
  });

  it("answers RATE_LIMITED and sends nothing while the previous code is young", async () => {
    const { service, prisma, mail } = setup({});
    prisma.emailCode.updateMany.mockResolvedValue({ count: 0 });
    prisma.emailCode.create.mockRejectedValue(uniqueViolation());

    await expect(service.issue("u1", "EMAIL_VERIFICATION")).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMITED,
    });
    expect(mail.sendTemplate).not.toHaveBeenCalled();
  });

  it("stores nothing and sends nothing for a BOT", async () => {
    const { service, prisma, mail } = setup({ user: { email: "bot@acme.com", role: "BOT" } });

    await expect(service.issue("u1", "PASSWORD_RESET")).resolves.toBe(false);
    expect(prisma.emailCode.updateMany).not.toHaveBeenCalled();
    expect(prisma.emailCode.create).not.toHaveBeenCalled();
    expect(mail.sendTemplate).not.toHaveBeenCalled();
  });

  it("stores nothing and sends nothing for an unknown user", async () => {
    const { service, prisma, mail } = setup({ user: null });

    await expect(service.issue("u1", "PASSWORD_RESET")).resolves.toBe(false);
    expect(prisma.emailCode.create).not.toHaveBeenCalled();
    expect(mail.sendTemplate).not.toHaveBeenCalled();
  });

  it("fails with MAIL_DISABLED before storing anything while mail is off", async () => {
    const { service, prisma, mail } = setup({ mailEnabled: false });

    await expect(service.issue("u1", "EMAIL_VERIFICATION")).rejects.toMatchObject({
      code: ErrorCode.MAIL_DISABLED,
    });
    expect(prisma.emailCode.updateMany).not.toHaveBeenCalled();
    expect(prisma.emailCode.create).not.toHaveBeenCalled();
    expect(mail.sendTemplate).not.toHaveBeenCalled();
  });
});
