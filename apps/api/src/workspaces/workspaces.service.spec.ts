import {
  createWorkspaceRoomSchema,
  createWorkspaceSchema,
  defaultStatusForCode,
  ErrorCode,
  updateWorkspaceRoomSchema,
  updateWorkspaceSchema,
} from "@app/contracts";

import { type PrismaService } from "../prisma/prisma.service";

import { WorkspacesService } from "./workspaces.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function project(role: "ADMIN" | "MEMBER" | null) {
  return {
    id: "project-1",
    slug: "xxx",
    memberships: role ? [{ role }] : [],
  };
}

function workspaceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "ws-1",
    projectId: "project-1",
    name: "DEV",
    slug: "dev",
    createdAt,
    updatedAt,
    project: { slug: "xxx" },
    ...overrides,
  };
}

function roomRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "room-1",
    workspaceId: "ws-1",
    name: "Dev Chat",
    slug: "dev-chat",
    kind: "CHAT" as const,
    createdAt,
    updatedAt,
    ...overrides,
  };
}

describe("defaultStatusForCode workspace codes", () => {
  it("maps workspace and room error codes", () => {
    expect(defaultStatusForCode(ErrorCode.WORKSPACE_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.ROOM_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.ROOM_KIND_INVALID)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.ROOM_INSUFFICIENT_ROLE)).toBe(403);
    expect(defaultStatusForCode(ErrorCode.ROOM_LAST_OWNER)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.ROOM_PARTICIPANT_EXISTS)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.MESSAGE_NOT_FOUND)).toBe(404);
  });
});

describe("workspace body schemas", () => {
  it("rejects a client-supplied slug", () => {
    expect(createWorkspaceSchema.safeParse({ name: "DEV", slug: "custom" }).success).toBe(false);
    expect(updateWorkspaceSchema.safeParse({ name: "DEV", slug: "custom" }).success).toBe(false);
  });

  it("rejects PRIVATE kind on a workspace room", () => {
    expect(createWorkspaceRoomSchema.safeParse({ name: "Secret", kind: "PRIVATE" }).success).toBe(
      false,
    );
  });

  it("rejects kind on a room update", () => {
    expect(updateWorkspaceRoomSchema.safeParse({ name: "Izinler", kind: "CHAT" }).success).toBe(
      false,
    );
  });
});

describe("WorkspacesService", () => {
  const prisma = {
    project: { findUnique: jest.fn() },
    workspace: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    room: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    membership: { findMany: jest.fn() },
    roomParticipant: { createMany: jest.fn() },
    $transaction: jest.fn(),
  };

  const realtime = { emitDirectoryChanged: jest.fn(), emitToUser: jest.fn() };
  const service = new WorkspacesService(prisma as unknown as PrismaService, realtime as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.membership.findMany.mockResolvedValue([{ userId: "user-1" }]);
  });

  it("creates a workspace with a generated slug and no rooms", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([]);
    prisma.workspace.create.mockImplementation((args: { data: { slug: string } }) =>
      workspaceRow({ slug: args.data.slug, name: "DEV" }),
    );

    const workspace = await service.create("user-1", "xxx", { name: "DEV" });

    expect(workspace.slug).toBe("dev");
    expect(workspace.projectSlug).toBe("xxx");
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("rejects a member creating a workspace", async () => {
    prisma.project.findUnique.mockResolvedValue(project("MEMBER"));

    await expect(service.create("user-1", "xxx", { name: "DEV" })).rejects.toMatchObject({
      code: ErrorCode.PROJECT_INSUFFICIENT_ROLE,
    });
    expect(prisma.workspace.create).not.toHaveBeenCalled();
  });

  it("hides a missing membership as PROJECT_NOT_FOUND", async () => {
    prisma.project.findUnique.mockResolvedValue(project(null));

    await expect(service.create("user-1", "xxx", { name: "DEV" })).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
  });

  it("suffixes a colliding workspace slug on the same project", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([{ slug: "genel" }]);
    prisma.workspace.create.mockImplementation((args: { data: { slug: string } }) =>
      workspaceRow({ slug: args.data.slug, name: "Genel" }),
    );

    const workspace = await service.create("user-1", "xxx", { name: "Genel" });

    expect(workspace.slug).toBe("genel-2");
  });

  it("renames a workspace and regenerates the slug", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.workspace.findMany.mockResolvedValue([{ slug: "dev" }]);
    prisma.workspace.update.mockImplementation((args: { data: { name: string; slug: string } }) =>
      workspaceRow({ name: args.data.name, slug: args.data.slug }),
    );

    const workspace = await service.update("user-1", "xxx", "dev", { name: "Platform" });

    expect(workspace.name).toBe("Platform");
    expect(workspace.slug).toBe("platform");
  });

  it("deletes a workspace without deleting the project", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.workspace.delete.mockResolvedValue(workspaceRow());

    await service.remove("user-1", "xxx", "dev");

    expect(prisma.workspace.delete).toHaveBeenCalledWith({ where: { id: "ws-1" } });
    expect(prisma.project.findUnique).toHaveBeenCalled();
  });

  it("rejects a member deleting a workspace", async () => {
    prisma.project.findUnique.mockResolvedValue(project("MEMBER"));

    await expect(service.remove("user-1", "xxx", "dev")).rejects.toMatchObject({
      code: ErrorCode.PROJECT_INSUFFICIENT_ROLE,
    });
    expect(prisma.workspace.delete).not.toHaveBeenCalled();
  });

  it("creates an announcement room without participants", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findMany.mockResolvedValue([]);
    prisma.room.create.mockImplementation((args: { data: { slug: string; kind: string } }) =>
      roomRow({ slug: args.data.slug, kind: args.data.kind, name: "Pull Request" }),
    );

    const room = await service.createRoom("user-1", "xxx", "dev", {
      name: "Pull Request",
      kind: "ANNOUNCEMENT",
    });

    expect(room.kind).toBe("ANNOUNCEMENT");
    expect(room.slug).toBe("pull-request");
    expect(prisma.room.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({
          participants: expect.anything() as unknown,
        }) as unknown,
      }),
    );
  });

  it("creates a chat room", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findMany.mockResolvedValue([]);
    prisma.room.create.mockImplementation((args: { data: { slug: string; kind: string } }) =>
      roomRow({ slug: args.data.slug, kind: args.data.kind }),
    );

    const room = await service.createRoom("user-1", "xxx", "dev", {
      name: "Dev Chat",
      kind: "CHAT",
    });

    expect(room.kind).toBe("CHAT");
  });

  it("rejects a member creating a room", async () => {
    prisma.project.findUnique.mockResolvedValue(project("MEMBER"));

    await expect(
      service.createRoom("user-1", "xxx", "dev", { name: "Dev Chat", kind: "CHAT" }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_INSUFFICIENT_ROLE });
  });

  it("suffixes a colliding room slug in the same workspace", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findMany.mockResolvedValue([{ slug: "duyurular" }]);
    prisma.room.create.mockImplementation((args: { data: { slug: string } }) =>
      roomRow({ slug: args.data.slug, name: "Duyurular", kind: "ANNOUNCEMENT" }),
    );

    const room = await service.createRoom("user-1", "xxx", "dev", {
      name: "Duyurular",
      kind: "ANNOUNCEMENT",
    });

    expect(room.slug).toBe("duyurular-2");
  });

  it("renames a room and keeps kind", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow({ name: "Absences", slug: "absences" }));
    prisma.room.findMany.mockResolvedValue([{ slug: "absences" }]);
    prisma.room.update.mockImplementation((args: { data: { name: string; slug: string } }) =>
      roomRow({ name: args.data.name, slug: args.data.slug, kind: "ANNOUNCEMENT" }),
    );

    const room = await service.updateRoom("user-1", "xxx", "dev", "absences", { name: "Izinler" });

    expect(room.name).toBe("Izinler");
    expect(room.slug).toBe("izinler");
    expect(room.kind).toBe("ANNOUNCEMENT");
  });

  it("deletes a room without deleting the workspace", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow());
    prisma.room.delete.mockResolvedValue(roomRow());

    await service.removeRoom("user-1", "xxx", "dev", "dev-chat");

    expect(prisma.room.delete).toHaveBeenCalledWith({ where: { id: "room-1" } });
    expect(prisma.workspace.delete).not.toHaveBeenCalled();
  });

  it("returns WORKSPACE_NOT_FOUND when the workspace is missing", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(null);

    await expect(service.remove("user-1", "xxx", "missing")).rejects.toMatchObject({
      code: ErrorCode.WORKSPACE_NOT_FOUND,
    });
  });
});
