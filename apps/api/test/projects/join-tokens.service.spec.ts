import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { type ProjectNotifier } from "../../src/projects/project-notifier";
import { ProjectsService } from "../../src/projects/projects.service";
import { fakeAccessSettings } from "../system-settings/access-settings.fake";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/projects/project-notifier", () => ({
  ProjectNotifier: class ProjectNotifier {},
}));

const createdAt = new Date("2026-06-01T12:00:00.000Z");
const updatedAt = new Date("2026-06-01T12:00:00.000Z");

function projectRow(role: "ADMIN" | "MEMBER" = "ADMIN") {
  return {
    id: "project-1",
    name: "İş Takibi",
    description: null,
    slug: "is-takibi",
    createdAt,
    updatedAt,
    memberships: [{ role }],
  };
}

function tokenRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "token-1",
    projectId: "project-1",
    token: "raw-token",
    expiresAt: null as Date | null,
    revokedAt: null as Date | null,
    createdById: "admin-1",
    createdAt,
    project: projectRow(),
    ...overrides,
  };
}

describe("ProjectsService join tokens", () => {
  const prisma = {
    project: { findUnique: jest.fn() },
    joinToken: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    membership: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    $queryRaw: jest.fn(),
    user: { findUnique: jest.fn() },
    room: { findMany: jest.fn() },
    roomParticipant: { createMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const memberJoined = jest.fn();
  const projectNotifier = { memberJoined } as unknown as ProjectNotifier;
  const service = new ProjectsService(
    prisma as unknown as PrismaService,
    projectNotifier,
    fakeAccessSettings(),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.project.findUnique.mockResolvedValue(projectRow());
    prisma.room.findMany.mockResolvedValue([]);
    prisma.roomParticipant.createMany.mockResolvedValue({ count: 0 });
    memberJoined.mockResolvedValue(undefined);
  });

  it("creates an unlimited token and a second active token", async () => {
    prisma.joinToken.create.mockImplementation((args: { data: Record<string, unknown> }) =>
      Promise.resolve({
        id: "token-1",
        revokedAt: null,
        createdAt,
        ...args.data,
      }),
    );

    const first = await service.createJoinToken("admin-1", "is-takibi", { duration: "unlimited" });
    const second = await service.createJoinToken("admin-1", "is-takibi", { duration: "1h" });

    expect(first.expiresAt).toBeNull();
    expect(first.status).toBe("active");
    expect(first.token).toEqual(expect.any(String));
    expect(second.status).toBe("active");
    expect(second.expiresAt).not.toBeNull();
    const expiry = new Date(second.expiresAt ?? "").getTime();
    expect(expiry - Date.now()).toBeGreaterThan(59 * 60 * 1000);
    expect(expiry - Date.now()).toBeLessThan(61 * 60 * 1000);
  });

  it("rejects a member and an outsider who has not joined", async () => {
    prisma.project.findUnique.mockResolvedValueOnce(projectRow("MEMBER"));
    await expect(
      service.createJoinToken("member-1", "is-takibi", { duration: "1d" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_INSUFFICIENT_ROLE });

    prisma.project.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.createJoinToken("outsider", "is-takibi", { duration: "1d" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
    expect(prisma.joinToken.create).not.toHaveBeenCalled();
  });

  it("lists raw tokens newest first with derived status", async () => {
    prisma.joinToken.findMany.mockResolvedValue([
      tokenRow({ id: "new", token: "raw-new", createdAt: new Date("2026-06-02T00:00:00.000Z") }),
      tokenRow({
        id: "old",
        token: "raw-old",
        revokedAt: new Date("2026-06-01T00:00:00.000Z"),
        expiresAt: new Date("2000-01-01T00:00:00.000Z"),
      }),
    ]);

    const page = await service.listJoinTokens("admin-1", "is-takibi");

    expect(prisma.joinToken.findMany).toHaveBeenCalledWith({
      where: { projectId: "project-1", revokedAt: null },
      orderBy: { createdAt: "desc" },
    });
    expect(page.data.map((item) => item.token)).toEqual(["raw-new", "raw-old"]);
    expect(page.data.map((item) => item.status)).toEqual(["active", "revoked"]);
  });

  it("marks an unrevoked past expiry as expired", async () => {
    prisma.joinToken.findMany.mockResolvedValue([
      tokenRow({ expiresAt: new Date("2000-01-01T00:00:00.000Z") }),
    ]);

    const page = await service.listJoinTokens("admin-1", "is-takibi");

    expect(page.data[0]?.status).toBe("expired");
  });

  it("revokes an active token and rejects an expired one", async () => {
    prisma.joinToken.findFirst.mockResolvedValueOnce(tokenRow());
    prisma.joinToken.update.mockResolvedValue(tokenRow({ revokedAt: new Date() }));

    const revoked = await service.revokeJoinToken("admin-1", "is-takibi", "token-1");
    expect(revoked.status).toBe("revoked");

    prisma.joinToken.findFirst.mockResolvedValueOnce(
      tokenRow({ expiresAt: new Date("2000-01-01T00:00:00.000Z") }),
    );
    await expect(service.revokeJoinToken("admin-1", "is-takibi", "token-1")).rejects.toMatchObject({
      code: ErrorCode.JOIN_TOKEN_INACTIVE,
    });
  });

  it("hides a missing token and blocks a member from revoking", async () => {
    prisma.joinToken.findFirst.mockResolvedValue(null);
    await expect(service.revokeJoinToken("admin-1", "is-takibi", "missing")).rejects.toMatchObject({
      code: ErrorCode.JOIN_TOKEN_NOT_FOUND,
    });

    prisma.project.findUnique.mockResolvedValue(projectRow("MEMBER"));
    await expect(service.revokeJoinToken("member-1", "is-takibi", "token-1")).rejects.toMatchObject(
      { code: ErrorCode.PROJECT_INSUFFICIENT_ROLE },
    );
    expect(prisma.joinToken.update).not.toHaveBeenCalled();
  });

  it("previews an active token without creating a membership", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());

    await expect(service.previewJoinToken("raw-token")).resolves.toEqual({
      projectName: "İş Takibi",
    });
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("creates a MEMBER membership and notifies admins", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());
    prisma.membership.findUnique.mockResolvedValue(null);
    prisma.membership.create.mockResolvedValue({ role: "MEMBER" });
    prisma.membership.findMany.mockResolvedValue([{ userId: "admin-1" }]);
    prisma.user.findUnique.mockResolvedValue({ email: "ada@example.com" });

    const project = await service.acceptJoinToken("user-2", "raw-token");

    expect(project.slug).toBe("is-takibi");
    expect(project.membershipRole).toBe("MEMBER");
    expect(prisma.membership.create).toHaveBeenCalledWith({
      data: { projectId: "project-1", userId: "user-2", role: "MEMBER" },
    });
    expect(memberJoined).toHaveBeenCalledWith(
      expect.objectContaining({
        projectSlug: "is-takibi",
        joinedUserId: "user-2",
        joinedUserEmail: "ada@example.com",
        adminUserIds: ["admin-1"],
      }),
    );
  });

  it("keeps an existing membership and does not notify", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());
    prisma.membership.findUnique.mockResolvedValue({ role: "ADMIN" });

    const project = await service.acceptJoinToken("admin-1", "raw-token");

    expect(project.membershipRole).toBe("ADMIN");
    expect(prisma.membership.create).not.toHaveBeenCalled();
    expect(memberJoined).not.toHaveBeenCalled();
  });

  it("lets two users join through the same active token", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());
    prisma.membership.findUnique.mockResolvedValue(null);
    prisma.membership.create.mockResolvedValue({ role: "MEMBER" });
    prisma.membership.findMany.mockResolvedValue([{ userId: "admin-1" }]);
    prisma.user.findUnique.mockResolvedValue({ email: "ada@example.com" });

    await service.acceptJoinToken("user-2", "raw-token");
    await service.acceptJoinToken("user-3", "raw-token");

    expect(prisma.membership.create).toHaveBeenCalledTimes(2);
  });

  it("rejects an expired token and a token removed with its project", async () => {
    prisma.joinToken.findUnique.mockResolvedValueOnce(
      tokenRow({ expiresAt: new Date("2000-01-01T00:00:00.000Z") }),
    );
    await expect(service.acceptJoinToken("user-2", "raw-token")).rejects.toMatchObject({
      code: ErrorCode.JOIN_TOKEN_INACTIVE,
    });

    prisma.joinToken.findUnique.mockResolvedValueOnce(null);
    await expect(service.acceptJoinToken("user-2", "gone")).rejects.toMatchObject({
      code: ErrorCode.JOIN_TOKEN_NOT_FOUND,
    });
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("treats a membership unique violation as the existing membership", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());
    prisma.membership.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ role: "MEMBER" });
    prisma.membership.create.mockRejectedValue({ code: "P2002" });

    const project = await service.acceptJoinToken("user-2", "raw-token");

    expect(project.membershipRole).toBe("MEMBER");
    expect(memberJoined).not.toHaveBeenCalled();
  });

  it("keeps the membership when the notification queue fails", async () => {
    prisma.joinToken.findUnique.mockResolvedValue(tokenRow());
    prisma.membership.findUnique.mockResolvedValue(null);
    prisma.membership.create.mockResolvedValue({ role: "MEMBER" });
    prisma.membership.findMany.mockResolvedValue([{ userId: "admin-1" }]);
    prisma.user.findUnique.mockResolvedValue({ email: "ada@example.com" });
    memberJoined.mockRejectedValue(new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED));

    const project = await service.acceptJoinToken("user-2", "raw-token");

    expect(project.membershipRole).toBe("MEMBER");
  });

  it("promotes a member and demotes an admin when another admin remains", async () => {
    prisma.membership.findUnique.mockResolvedValueOnce({
      userId: "user-2",
      role: "MEMBER",
      user: { email: "ada@example.com", name: "Ada" },
    });
    prisma.membership.update.mockResolvedValueOnce({
      userId: "user-2",
      role: "ADMIN",
      user: { email: "ada@example.com", name: "Ada" },
    });

    const promoted = await service.updateMemberRole("admin-1", "is-takibi", "user-2", {
      role: "ADMIN",
    });

    expect(promoted.role).toBe("ADMIN");
    expect(prisma.$queryRaw).not.toHaveBeenCalled();

    prisma.membership.findUnique.mockResolvedValueOnce({
      userId: "user-2",
      role: "ADMIN",
      user: { email: "ada@example.com", name: "Ada" },
    });
    prisma.membership.count.mockResolvedValueOnce(1);
    prisma.membership.update.mockResolvedValueOnce({
      userId: "user-2",
      role: "MEMBER",
      user: { email: "ada@example.com", name: "Ada" },
    });

    const demoted = await service.updateMemberRole("admin-1", "is-takibi", "user-2", {
      role: "MEMBER",
    });

    expect(demoted.role).toBe("MEMBER");
    expect(prisma.$queryRaw).toHaveBeenCalled();
  });

  it("rejects demoting the last admin and a missing membership", async () => {
    prisma.membership.findUnique.mockResolvedValueOnce({
      userId: "admin-1",
      role: "ADMIN",
      user: { email: "ada@example.com", name: null },
    });
    prisma.membership.count.mockResolvedValueOnce(0);

    await expect(
      service.updateMemberRole("admin-1", "is-takibi", "admin-1", { role: "MEMBER" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_LAST_ADMIN });
    expect(prisma.membership.update).not.toHaveBeenCalled();

    prisma.membership.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateMemberRole("admin-1", "is-takibi", "missing", { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: ErrorCode.MEMBERSHIP_NOT_FOUND });
  });

  it("rejects a member and an outsider who change a role", async () => {
    prisma.project.findUnique.mockResolvedValueOnce(projectRow("MEMBER"));
    await expect(
      service.updateMemberRole("member-1", "is-takibi", "user-2", { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_INSUFFICIENT_ROLE });

    prisma.project.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateMemberRole("outsider", "is-takibi", "user-2", { role: "ADMIN" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("removes a member and does not notify", async () => {
    prisma.membership.findUnique.mockResolvedValueOnce({ role: "MEMBER" });
    prisma.membership.delete.mockResolvedValueOnce({ id: "membership-2" });

    await service.removeMember("admin-1", "is-takibi", "user-2");

    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.membership.delete).toHaveBeenCalledWith({
      where: { projectId_userId: { projectId: "project-1", userId: "user-2" } },
    });
    expect(memberJoined).not.toHaveBeenCalled();
    expect(prisma.joinToken.update).not.toHaveBeenCalled();
    expect(prisma.joinToken.create).not.toHaveBeenCalled();
  });

  it("rejects removing an admin, including the caller", async () => {
    prisma.membership.findUnique.mockResolvedValueOnce({ role: "ADMIN" });
    await expect(service.removeMember("admin-1", "is-takibi", "user-2")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_ADMIN_NOT_REMOVABLE,
    });

    prisma.membership.findUnique.mockResolvedValueOnce({ role: "ADMIN" });
    await expect(service.removeMember("admin-1", "is-takibi", "admin-1")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_ADMIN_NOT_REMOVABLE,
    });
    expect(prisma.membership.delete).not.toHaveBeenCalled();
  });

  it("rejects a missing member", async () => {
    prisma.membership.findUnique.mockResolvedValueOnce(null);
    await expect(service.removeMember("admin-1", "is-takibi", "missing")).rejects.toMatchObject({
      code: ErrorCode.MEMBERSHIP_NOT_FOUND,
    });
    expect(prisma.membership.delete).not.toHaveBeenCalled();
  });

  it("rejects a member and an outsider who remove someone", async () => {
    prisma.project.findUnique.mockResolvedValueOnce(projectRow("MEMBER"));
    await expect(service.removeMember("member-1", "is-takibi", "user-2")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_INSUFFICIENT_ROLE,
    });

    prisma.project.findUnique.mockResolvedValueOnce(null);
    await expect(service.removeMember("outsider", "is-takibi", "user-2")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
    expect(prisma.membership.delete).not.toHaveBeenCalled();
  });
});
