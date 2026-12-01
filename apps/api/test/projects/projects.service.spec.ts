import {
  createProjectSchema,
  defaultStatusForCode,
  ErrorCode,
  updateProjectSchema,
} from "@abinest/contracts";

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

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function projectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "project-1",
    name: "İş Takibi",
    description: null,
    slug: "is-takibi",
    createdAt,
    updatedAt,
    memberships: [{ role: "ADMIN" as const }],
    ...overrides,
  };
}

describe("defaultStatusForCode project codes", () => {
  it("maps project error codes to their HTTP statuses", () => {
    expect(defaultStatusForCode(ErrorCode.PROJECT_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.PROJECT_INSUFFICIENT_ROLE)).toBe(403);
    expect(defaultStatusForCode(ErrorCode.JOIN_TOKEN_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.JOIN_TOKEN_INACTIVE)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.PROJECT_LAST_ADMIN)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.PROJECT_ADMIN_NOT_REMOVABLE)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.MEMBERSHIP_NOT_FOUND)).toBe(404);
  });
});

describe("project body schemas", () => {
  it("rejects a client-supplied slug", () => {
    expect(createProjectSchema.safeParse({ name: "İş Takibi", slug: "custom" }).success).toBe(
      false,
    );
    expect(updateProjectSchema.safeParse({ name: "Yeni", slug: "custom" }).success).toBe(false);
  });

  it("rejects an empty update and accepts a name or a cleared description", () => {
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
    expect(updateProjectSchema.safeParse({ name: "Yeni" }).success).toBe(true);
    expect(updateProjectSchema.safeParse({ description: null }).success).toBe(true);
    expect(updateProjectSchema.safeParse({ description: "   " }).data?.description).toBeNull();
  });
});

describe("ProjectsService", () => {
  const prisma = {
    project: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const projectNotifier = { memberJoined: jest.fn() } as unknown as ProjectNotifier;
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
  });

  it("creates a project and an ADMIN membership in one transaction", async () => {
    prisma.project.findMany.mockResolvedValue([]);
    prisma.project.create.mockImplementation(
      (args: { data: { slug: string; description: string | null } }) =>
        projectRow({ slug: args.data.slug, description: args.data.description }),
    );

    const project = await service.create(
      { userId: "user-1", role: "USER" },
      { name: "İş Takibi", description: undefined },
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: "İş Takibi",
          slug: "is-takibi",
          description: null,
          memberships: { create: { userId: "user-1", role: "ADMIN" } },
        }) as unknown,
      }),
    );
    expect(project.slug).toBe("is-takibi");
    expect(project.membershipRole).toBe("ADMIN");
  });

  it("does not assign the reserved create-screen slug", async () => {
    prisma.project.findMany.mockResolvedValue([]);
    prisma.project.create.mockImplementation((args: { data: { slug: string } }) =>
      projectRow({ slug: args.data.slug }),
    );

    const project = await service.create({ userId: "user-1", role: "USER" }, { name: "New" });

    expect(project.slug).toBe("new-2");
  });

  it("suffixes the slug when the base is already taken", async () => {
    prisma.project.findMany.mockResolvedValue([{ slug: "is-takibi" }]);
    prisma.project.create.mockImplementation((args: { data: { slug: string } }) =>
      projectRow({ slug: args.data.slug }),
    );

    const project = await service.create({ userId: "user-1", role: "USER" }, { name: "İş Takibi" });

    expect(project.slug).toBe("is-takibi-2");
  });

  it("retries with the next slug when the unique index rejects the first insert", async () => {
    prisma.project.findMany.mockResolvedValue([]);
    prisma.project.create
      .mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }))
      .mockImplementationOnce((args: { data: { slug: string } }) =>
        projectRow({ slug: args.data.slug }),
      );

    const project = await service.create({ userId: "user-1", role: "USER" }, { name: "İş Takibi" });

    expect(project.slug).toBe("is-takibi-2");
    expect(prisma.project.create).toHaveBeenCalledTimes(2);
  });

  it("regenerates the slug when the name changes", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow());
    prisma.project.findMany.mockResolvedValue([{ slug: "is-takibi" }]);
    prisma.project.update.mockImplementation((args: { data: { name: string; slug: string } }) =>
      projectRow({ name: args.data.name, slug: args.data.slug }),
    );

    const project = await service.update("user-1", "is-takibi", { name: "Yeni ad" });

    const calls = prisma.project.update.mock.calls as [{ data: { name: string; slug: string } }][];
    expect(calls[0]?.[0].data).toEqual({ name: "Yeni ad", slug: "yeni-ad" });
    expect(project.slug).toBe("yeni-ad");
    expect(project.name).toBe("Yeni ad");
  });

  it("keeps the current slug when the new name slugifies to it", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow());
    prisma.project.findMany.mockResolvedValue([{ slug: "is-takibi" }]);
    prisma.project.update.mockImplementation((args: { data: { slug: string } }) =>
      projectRow({ slug: args.data.slug }),
    );

    const project = await service.update("user-1", "is-takibi", { name: "İş Takibi!" });

    expect(project.slug).toBe("is-takibi");
  });

  it("suffixes a renamed slug when the new base is taken", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow());
    prisma.project.findMany.mockResolvedValue([{ slug: "yeni-ad" }]);
    prisma.project.update.mockImplementation((args: { data: { name: string; slug: string } }) =>
      projectRow({ name: args.data.name, slug: args.data.slug }),
    );

    const project = await service.update("user-1", "is-takibi", { name: "Yeni ad" });

    expect(project.slug).toBe("yeni-ad-2");
  });

  it("leaves the slug unchanged when only the description changes", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow());
    prisma.project.update.mockResolvedValue(projectRow({ description: null }));

    const project = await service.update("user-1", "is-takibi", { description: null });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    const calls = prisma.project.update.mock.calls as [{ data: { description: null } }][];
    expect(calls[0]?.[0].data).toEqual({ description: null });
    expect(project.slug).toBe("is-takibi");
  });

  it("lists only the caller's memberships", async () => {
    prisma.project.findMany.mockResolvedValue([projectRow(), projectRow({ id: "project-2" })]);

    const page = await service.list("user-1", { limit: 1, sort: [] });

    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { memberships: { some: { userId: "user-1" } } },
        take: 2,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
    expect(page.data).toHaveLength(1);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe("project-1");
    expect(page.data[0]?.membershipRole).toBe("ADMIN");
  });

  it("returns PROJECT_NOT_FOUND for a missing slug and for a non-member", async () => {
    prisma.project.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(projectRow({ memberships: [] }));

    await expect(service.get("user-2", "missing")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
    await expect(service.get("user-2", "is-takibi")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
  });

  it("rejects update and delete from a MEMBER without writing", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow({ memberships: [{ role: "MEMBER" }] }));

    await expect(service.update("user-2", "is-takibi", { name: "Yeni" })).rejects.toBeInstanceOf(
      AppException,
    );
    await expect(service.update("user-2", "is-takibi", { name: "Yeni" })).rejects.toMatchObject({
      code: ErrorCode.PROJECT_INSUFFICIENT_ROLE,
    });
    await expect(service.remove("user-2", "is-takibi")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_INSUFFICIENT_ROLE,
    });
    expect(prisma.project.update).not.toHaveBeenCalled();
    expect(prisma.project.delete).not.toHaveBeenCalled();
  });

  it("returns PROJECT_NOT_FOUND when an outsider updates or deletes", async () => {
    prisma.project.findUnique.mockResolvedValue(projectRow({ memberships: [] }));

    await expect(service.update("user-2", "is-takibi", { name: "Yeni" })).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
    await expect(service.remove("user-2", "is-takibi")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
    expect(prisma.project.update).not.toHaveBeenCalled();
    expect(prisma.project.delete).not.toHaveBeenCalled();
  });

  it("deletes the project and a later read is PROJECT_NOT_FOUND", async () => {
    prisma.project.findUnique.mockResolvedValueOnce(projectRow()).mockResolvedValueOnce(null);
    prisma.project.delete.mockResolvedValue(projectRow());

    await service.remove("user-1", "is-takibi");
    await expect(service.get("user-1", "is-takibi")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });

    expect(prisma.project.delete).toHaveBeenCalledWith({ where: { id: "project-1" } });
  });
});
