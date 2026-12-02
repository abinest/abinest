import { defaultStatusForCode, ErrorCode, updateAdminUserSchema } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { UsersService } from "../../src/users/users.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    email: "Ada@Example.com",
    name: "Ada",
    role: "ADMIN" as const,
    emailVerified: true,
    createdAt,
    updatedAt,
    ...overrides,
  };
}

describe("defaultStatusForCode USER_LAST_ADMIN", () => {
  it("maps USER_LAST_ADMIN to 409", () => {
    expect(defaultStatusForCode(ErrorCode.USER_LAST_ADMIN)).toBe(409);
  });
});

describe("updateAdminUserSchema", () => {
  it("rejects a body with neither name nor role", () => {
    expect(updateAdminUserSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a name, a role, or a cleared name", () => {
    expect(updateAdminUserSchema.safeParse({ name: "Ada" }).success).toBe(true);
    expect(updateAdminUserSchema.safeParse({ role: "USER" }).success).toBe(true);
    expect(updateAdminUserSchema.safeParse({ name: null }).success).toBe(true);
  });

  it("rejects emailVerified and any other unknown key", () => {
    expect(updateAdminUserSchema.safeParse({ emailVerified: false }).success).toBe(false);
    expect(updateAdminUserSchema.safeParse({ name: "Ada", emailVerified: false }).success).toBe(
      false,
    );
  });

  it("rejects role BOT", () => {
    expect(updateAdminUserSchema.safeParse({ role: "BOT" }).success).toBe(false);
  });
});

describe("UsersService", () => {
  const prisma = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const service = new UsersService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
  });

  it("lists with role and case-insensitive email filters and omits the password hash", async () => {
    prisma.user.findMany.mockResolvedValue([
      userRow(),
      userRow({ id: "user-2", email: "ada.other@example.com" }),
    ]);

    const page = await service.list({
      limit: 1,
      sort: [],
      filter: { role: "ADMIN", email: "ada" },
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          role: "ADMIN",
          email: { contains: "ada", mode: "insensitive" },
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          emailVerified: true,
          createdAt: true,
          updatedAt: true,
        },
        take: 2,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
    expect(page.data).toHaveLength(1);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe("user-1");
    expect(page.data[0]).not.toHaveProperty("passwordHash");
    expect(page.data[0]?.createdAt).toBe(createdAt.toISOString());
    expect(page.data[0]?.role).toBe("ADMIN");
  });

  it("omits BOT accounts from an unfiltered list", async () => {
    prisma.user.findMany.mockResolvedValue([userRow()]);

    await service.list({ limit: 20, sort: [] });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { role: { not: "BOT" } },
      }),
    );
  });

  it("returns USER_NOT_FOUND when the user does not exist", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.get("missing")).rejects.toBeInstanceOf(AppException);
    await expect(service.get("missing")).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
    });
  });

  it("returns USER_NOT_FOUND for a BOT id", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow({ id: "bot-1", role: "BOT" }));

    await expect(service.get("bot-1")).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
    });
  });

  it("returns a public user without a password hash", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow());

    const user = await service.get("user-1");

    expect(user).not.toHaveProperty("passwordHash");
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  it("rejects demoting the last admin and does not write", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow({ role: "ADMIN" }));
    prisma.user.count.mockResolvedValue(0);

    await expect(service.update("user-1", { role: "USER" })).rejects.toMatchObject({
      code: ErrorCode.USER_LAST_ADMIN,
    });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("demotes an admin when another admin remains", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow({ role: "ADMIN" }));
    prisma.user.count.mockResolvedValue(1);
    prisma.user.update.mockResolvedValue(userRow({ role: "USER" }));

    const user = await service.update("user-1", { role: "USER" });

    expect(user.role).toBe("USER");
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { role: "USER" } }),
    );
  });

  it("promotes a user without locking admin rows", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow({ role: "USER" }));
    prisma.user.update.mockResolvedValue(userRow({ role: "ADMIN" }));

    const user = await service.update("user-1", { role: "ADMIN" });

    expect(user.role).toBe("ADMIN");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("renames the last admin without the admin lock", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow({ role: "ADMIN" }));
    prisma.user.update.mockResolvedValue(userRow({ name: "New" }));

    const user = await service.update("user-1", { name: "New" });

    expect(user.name).toBe("New");
    expect(user.role).toBe("ADMIN");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { name: "New" } }),
    );
  });

  describe("verifyEmail", () => {
    it("marks an unverified user as verified and returns the public user", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", role: "USER" });
      prisma.user.update.mockResolvedValue(userRow({ role: "USER", emailVerified: true }));

      const result = await service.verifyEmail("user-1");

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "user-1" }, data: { emailVerified: true } }),
      );
      expect(result).toMatchObject({ id: "user-1", emailVerified: true });
      expect(JSON.stringify(result)).not.toContain("passwordHash");
    });

    it("succeeds without changing anything for a verified user", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", role: "USER" });
      prisma.user.update.mockResolvedValue(userRow({ role: "USER", emailVerified: true }));

      await expect(service.verifyEmail("user-1")).resolves.toMatchObject({ emailVerified: true });
    });

    it.each([
      ["a missing user", null],
      ["a BOT", { id: "bot-1", role: "BOT" }],
    ])("answers USER_NOT_FOUND for %s", async (_name, row) => {
      prisma.user.findUnique.mockResolvedValue(row);

      await expect(service.verifyEmail("x")).rejects.toMatchObject({
        code: ErrorCode.USER_NOT_FOUND,
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
