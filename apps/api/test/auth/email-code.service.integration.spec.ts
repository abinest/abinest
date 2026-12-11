import { resolve } from "node:path";

import { config as loadEnv } from "dotenv";

import { EmailCodeService } from "../../src/auth/email-code.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { mockDeriveKey } from "../config/mock-derive-key";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

describeDb("EmailCodeService against PostgreSQL", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let prisma: PrismaService;
  let service: EmailCodeService;
  let sendTemplate: jest.Mock;
  let userId: string;

  const lastCode = (): string => {
    const calls = sendTemplate.mock.calls as [{ vars: { code: string } }][];
    return calls[calls.length - 1][0].vars.code;
  };
  const wrongCode = (): string => (lastCode() === "000000" ? "000001" : "000000");
  const age = (field: "issuedAt" | "expiresAt", ms: number) =>
    prisma.emailCode.updateMany({
      where: { userId },
      data: { [field]: new Date(Date.now() + ms) },
    });

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();
    sendTemplate = jest.fn();
    service = new EmailCodeService(
      prisma,
      { deriveKey: mockDeriveKey("integration-secret") } as AppConfigService,
      { enabled: true, sendTemplate } as never,
    );
    const user = await prisma.user.create({
      data: { email: `code-it-${suffix}@example.test`, passwordHash: "integration-test" },
      select: { id: true },
    });
    userId = user.id;
  });

  beforeEach(async () => {
    sendTemplate.mockClear();
    await prisma.emailCode.deleteMany({ where: { userId } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("accepts the emailed code once", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");

    await expect(service.verify(userId, "EMAIL_VERIFICATION", lastCode())).resolves.toBe(true);
    await expect(service.verify(userId, "EMAIL_VERIFICATION", lastCode())).resolves.toBe(false);
  });

  it("stores only a hash", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");

    const row = await prisma.emailCode.findUniqueOrThrow({
      where: { userId_purpose: { userId, purpose: "EMAIL_VERIFICATION" } },
    });
    expect(JSON.stringify(row)).not.toContain(lastCode());
  });

  it("rejects an expired code", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");
    await age("expiresAt", -1000);

    await expect(service.verify(userId, "EMAIL_VERIFICATION", lastCode())).resolves.toBe(false);
  });

  it("locks the code after five attempts, even for the right code", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");
    for (let i = 0; i < 5; i += 1) {
      await expect(service.check(userId, "EMAIL_VERIFICATION", wrongCode())).resolves.toBe(false);
    }

    await expect(service.verify(userId, "EMAIL_VERIFICATION", lastCode())).resolves.toBe(false);
  });

  it("counts at most five of twenty parallel guesses", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");

    await Promise.all(
      Array.from({ length: 20 }, () => service.check(userId, "EMAIL_VERIFICATION", wrongCode())),
    );

    const row = await prisma.emailCode.findUniqueOrThrow({
      where: { userId_purpose: { userId, purpose: "EMAIL_VERIFICATION" } },
    });
    expect(row.attempts).toBe(5);
  });

  it("lets only one of two parallel correct submissions use the code", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");
    const code = lastCode();

    const results = await Promise.all([
      service.verify(userId, "EMAIL_VERIFICATION", code),
      service.verify(userId, "EMAIL_VERIFICATION", code),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("keeps the code usable after a check that is not consumed", async () => {
    await service.issue(userId, "PASSWORD_RESET");

    await expect(service.check(userId, "PASSWORD_RESET", lastCode())).resolves.toBe(true);
    await expect(service.consume(userId, "PASSWORD_RESET", lastCode())).resolves.toBe(true);
    await expect(service.consume(userId, "PASSWORD_RESET", lastCode())).resolves.toBe(false);
  });

  it("does not use up a code issued after the check", async () => {
    await service.issue(userId, "PASSWORD_RESET");
    const first = lastCode();
    await service.check(userId, "PASSWORD_RESET", first);
    await age("issuedAt", -61_000);
    await service.issue(userId, "PASSWORD_RESET");

    await expect(service.consume(userId, "PASSWORD_RESET", first)).resolves.toBe(false);
    await expect(service.verify(userId, "PASSWORD_RESET", lastCode())).resolves.toBe(true);
  });

  it("replaces the previous code and resets the attempts", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");
    const first = lastCode();
    await service.check(userId, "EMAIL_VERIFICATION", wrongCode());
    await age("issuedAt", -61_000);
    await service.issue(userId, "EMAIL_VERIFICATION");

    await expect(service.check(userId, "EMAIL_VERIFICATION", first)).resolves.toBe(
      first === lastCode(),
    );
    const rows = await prisma.emailCode.findMany({ where: { userId } });
    expect(rows).toHaveLength(1);
    await expect(service.verify(userId, "EMAIL_VERIFICATION", lastCode())).resolves.toBe(true);
  });

  it("refuses a second code within 60 seconds and keeps the first", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");
    const first = lastCode();
    sendTemplate.mockClear();

    await expect(service.issue(userId, "EMAIL_VERIFICATION")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    expect(sendTemplate).not.toHaveBeenCalled();
    await expect(service.verify(userId, "EMAIL_VERIFICATION", first)).resolves.toBe(true);
  });

  it("issues only one of two parallel requests", async () => {
    const results = await Promise.allSettled([
      service.issue(userId, "EMAIL_VERIFICATION"),
      service.issue(userId, "EMAIL_VERIFICATION"),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("does not accept a code for the other purpose", async () => {
    await service.issue(userId, "EMAIL_VERIFICATION");

    await expect(service.verify(userId, "PASSWORD_RESET", lastCode())).resolves.toBe(false);
  });
});
