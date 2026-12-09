import {
  createWorkspaceRoomSchema,
  createWorkspaceSchema,
  defaultStatusForCode,
  ErrorCode,
  updateWorkspaceRoomSchema,
  updateWorkspaceSchema,
} from "@abinest/contracts";

import { type Prisma } from "../../src/generated/prisma/client";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { createWorkspaceParticipantsForMember } from "../../src/rooms/room-unread";
import { type StorageService } from "../../src/storage/storage.types";
import { WorkspacesService } from "../../src/workspaces/workspaces.service";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

jest.mock("../../src/prisma/prisma.service", () => ({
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
    position: 0,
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
    pluginId: null as string | null,
    pluginRoomType: null as string | null,
    position: 0,
    archivedAt: null as Date | null,
    createdAt,
    updatedAt,
    ...overrides,
  };
}

function pluginRoomRow(overrides: Record<string, unknown> = {}) {
  return roomRow({
    name: "Roadmap",
    slug: "roadmap",
    kind: "PLUGIN",
    pluginId: "board-plugin",
    pluginRoomType: "board",
    ...overrides,
  });
}

describe("defaultStatusForCode workspace codes", () => {
  it("maps workspace and room error codes", () => {
    expect(defaultStatusForCode(ErrorCode.WORKSPACE_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.ROOM_NOT_FOUND)).toBe(404);
    expect(defaultStatusForCode(ErrorCode.ROOM_KIND_INVALID)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.ROOM_PARTICIPANT_EXISTS)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.ROOM_ARCHIVED)).toBe(409);
    expect(defaultStatusForCode(ErrorCode.ROOM_NOT_ARCHIVED)).toBe(409);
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
      aggregate: jest.fn(),
    },
    room: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      aggregate: jest.fn(),
    },
    membership: { findMany: jest.fn() },
    roomParticipant: { createMany: jest.fn() },
    messageAttachment: { findMany: jest.fn() },
    pluginInstall: { findUnique: jest.fn(), findMany: jest.fn() },
    file: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };

  const realtime = { emitDirectoryChanged: jest.fn(), emitToUser: jest.fn() };
  const storage: jest.Mocked<Pick<StorageService, "deleteObjects" | "getObject">> = {
    deleteObjects: jest.fn(),
    getObject: jest.fn(),
  };
  const messageFiles = new MessageFilesService(
    prisma as unknown as PrismaService,
    storage as unknown as StorageService,
    fakeFilesSettings(),
  );
  const roomTypes = new PluginRoomTypeRegistry();
  const service = new WorkspacesService(
    prisma as unknown as PrismaService,
    realtime as never,
    messageFiles,
    roomTypes,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.membership.findMany.mockResolvedValue([{ userId: "user-1" }]);
    prisma.workspace.aggregate.mockResolvedValue({ _max: { position: null } });
    prisma.room.aggregate.mockResolvedValue({ _max: { position: null } });
    prisma.messageAttachment.findMany.mockResolvedValue([]);
    prisma.file.deleteMany.mockResolvedValue({ count: 0 });
    storage.deleteObjects.mockResolvedValue(undefined);
    prisma.pluginInstall.findMany.mockResolvedValue([]);
    roomTypes.clear("board-plugin");
    roomTypes.clear("kanban-plugin");
  });

  it("creates a workspace with a generated slug and no rooms", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([]);
    prisma.workspace.create.mockImplementation(
      (args: { data: { slug: string; position: number } }) =>
        workspaceRow({ slug: args.data.slug, name: "DEV", position: args.data.position }),
    );

    const workspace = await service.create("user-1", "xxx", { name: "DEV" });

    expect(workspace.slug).toBe("dev");
    expect(workspace.projectSlug).toBe("xxx");
    expect(workspace.position).toBe(0);
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("appends a second workspace after the current max position", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([]);
    prisma.workspace.aggregate.mockResolvedValue({ _max: { position: 0 } });
    prisma.workspace.create.mockImplementation(
      (args: { data: { slug: string; position: number } }) =>
        workspaceRow({
          id: "ws-2",
          slug: args.data.slug,
          name: "Platform",
          position: args.data.position,
        }),
    );

    const workspace = await service.create("user-1", "xxx", { name: "Platform" });

    expect(workspace.position).toBe(1);
  });

  it("reserves the order workspace slug", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([]);
    prisma.workspace.create.mockImplementation(
      (args: { data: { slug: string; position: number } }) =>
        workspaceRow({ slug: args.data.slug, name: "order", position: args.data.position }),
    );

    const workspace = await service.create("user-1", "xxx", { name: "order" });

    expect(workspace.slug).toBe("order-2");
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
    prisma.room.create.mockImplementation(
      (args: { data: { slug: string; kind: string; position: number } }) =>
        roomRow({
          slug: args.data.slug,
          kind: args.data.kind,
          name: "Pull Request",
          position: args.data.position,
        }),
    );

    const room = await service.createRoom("user-1", "xxx", "dev", {
      name: "Pull Request",
      kind: "ANNOUNCEMENT",
    });

    expect(room.kind).toBe("ANNOUNCEMENT");
    expect(room.slug).toBe("pull-request");
    expect(room.position).toBe(0);
    expect(room.archivedAt).toBeNull();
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
    prisma.room.create.mockImplementation(
      (args: { data: { slug: string; kind: string; position: number } }) =>
        roomRow({ slug: args.data.slug, kind: args.data.kind, position: args.data.position }),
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
    expect(prisma.file.deleteMany).not.toHaveBeenCalled();
  });

  it("purges attached files after a room delete", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow());
    const order: string[] = [];
    prisma.messageAttachment.findMany.mockImplementation(() => {
      order.push("snapshot");
      return [{ file: { id: "file-1", storageKey: "files/file-1" } }];
    });
    prisma.room.delete.mockImplementation(() => {
      order.push("delete-room");
      return roomRow();
    });
    prisma.file.deleteMany.mockImplementation(() => {
      order.push("delete-files");
      return { count: 1 };
    });
    storage.deleteObjects.mockImplementation(() => {
      order.push("delete-objects");
      return Promise.resolve();
    });

    await service.removeRoom("user-1", "xxx", "dev", "dev-chat");

    expect(order).toEqual(["snapshot", "delete-room", "delete-files", "delete-objects"]);
    expect(prisma.file.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["file-1"] } } });
    expect(storage.deleteObjects).toHaveBeenCalledWith(["files/file-1"]);
  });

  it("purges attached files after a workspace delete", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.messageAttachment.findMany.mockResolvedValue([
      { file: { id: "file-9", storageKey: "files/file-9" } },
    ]);
    prisma.workspace.delete.mockResolvedValue(workspaceRow());
    prisma.file.deleteMany.mockResolvedValue({ count: 1 });

    await service.remove("user-1", "xxx", "dev");

    expect(prisma.workspace.delete).toHaveBeenCalledWith({ where: { id: "ws-1" } });
    expect(prisma.file.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["file-9"] } } });
    expect(storage.deleteObjects).toHaveBeenCalledWith(["files/file-9"]);
  });

  it("returns WORKSPACE_NOT_FOUND when the workspace is missing", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(null);

    await expect(service.remove("user-1", "xxx", "missing")).rejects.toMatchObject({
      code: ErrorCode.WORKSPACE_NOT_FOUND,
    });
  });

  it("reorders workspaces into a dense position sequence", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([{ id: "ws-1" }, { id: "ws-2" }]);
    prisma.workspace.update.mockResolvedValue(workspaceRow());

    await service.reorder("user-1", "xxx", { workspaceIds: ["ws-2", "ws-1"] });

    expect(prisma.workspace.update).toHaveBeenNthCalledWith(1, {
      where: { id: "ws-2" },
      data: { position: 0 },
    });
    expect(prisma.workspace.update).toHaveBeenNthCalledWith(2, {
      where: { id: "ws-1" },
      data: { position: 1 },
    });
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-1"], undefined);
  });

  it("rejects a reorder that omits a sibling", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findMany.mockResolvedValue([{ id: "ws-1" }, { id: "ws-2" }]);

    await expect(
      service.reorder("user-1", "xxx", { workspaceIds: ["ws-1"] }),
    ).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(prisma.workspace.update).not.toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged).not.toHaveBeenCalled();
  });

  it("rejects a member reordering workspaces", async () => {
    prisma.project.findUnique.mockResolvedValue(project("MEMBER"));

    await expect(
      service.reorder("user-1", "xxx", { workspaceIds: ["ws-1"] }),
    ).rejects.toMatchObject({ code: ErrorCode.PROJECT_INSUFFICIENT_ROLE });
  });

  it("reorders active rooms and rejects an archived id", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findMany.mockResolvedValue([{ id: "room-1" }, { id: "room-2" }]);
    prisma.room.update.mockResolvedValue(roomRow());

    await service.reorderRooms("user-1", "xxx", "dev", { roomIds: ["room-2", "room-1"] });

    expect(prisma.room.update).toHaveBeenCalledTimes(2);

    await expect(
      service.reorderRooms("user-1", "xxx", "dev", {
        roomIds: ["room-1", "room-2", "archived-1"],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
  });

  it("archives a room, clears position, and renumbers remaining rooms", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow({ position: 0 }));
    prisma.room.update.mockImplementation(
      (args: { where: { id: string }; data: Record<string, unknown> }) => {
        if (args.where.id === "room-1") {
          return roomRow({
            archivedAt: args.data.archivedAt as Date,
            position: args.data.position as number | null,
          });
        }
        return roomRow({ id: args.where.id, position: args.data.position as number });
      },
    );
    prisma.room.findMany.mockResolvedValue([{ id: "room-2" }]);

    const room = await service.archiveRoom("user-1", "xxx", "dev", "dev-chat");

    expect(room.archivedAt).not.toBeNull();
    expect(room.position).toBeNull();
    expect(prisma.room.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "room-2" },
        data: { position: 0 },
      }),
    );
    expect(realtime.emitDirectoryChanged).toHaveBeenCalled();
  });

  it("rejects archiving an already archived room", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(
      roomRow({ archivedAt: new Date("2026-01-04T00:00:00.000Z"), position: null }),
    );

    await expect(service.archiveRoom("user-1", "xxx", "dev", "dev-chat")).rejects.toMatchObject({
      code: ErrorCode.ROOM_ARCHIVED,
    });
  });

  it("restores an archived room to the end of the active list", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(
      roomRow({ archivedAt: new Date("2026-01-04T00:00:00.000Z"), position: null }),
    );
    prisma.room.aggregate.mockResolvedValue({ _max: { position: 1 } });
    prisma.room.update.mockImplementation(
      (args: { data: { archivedAt: Date | null; position: number } }) =>
        roomRow({ archivedAt: args.data.archivedAt, position: args.data.position }),
    );

    const room = await service.restoreRoom("user-1", "xxx", "dev", "dev-chat");

    expect(room.archivedAt).toBeNull();
    expect(room.position).toBe(2);
  });

  it("rejects restoring a room that is not archived", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow());

    await expect(service.restoreRoom("user-1", "xxx", "dev", "dev-chat")).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_ARCHIVED,
    });
  });

  it("emits directory.changed after a room rename", async () => {
    prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
    prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
    prisma.room.findFirst.mockResolvedValue(roomRow({ name: "Absences", slug: "absences" }));
    prisma.room.findMany.mockResolvedValue([{ slug: "absences" }]);
    prisma.room.update.mockImplementation((args: { data: { name: string; slug: string } }) =>
      roomRow({ name: args.data.name, slug: args.data.slug, kind: "ANNOUNCEMENT" }),
    );

    await service.updateRoom("user-1", "xxx", "dev", "absences", { name: "Izinler" });

    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-1"], "room-1");
  });

  describe("plugin rooms", () => {
    const board = {
      name: "Roadmap",
      kind: "PLUGIN" as const,
      pluginId: "board-plugin",
      pluginRoomType: "board",
    };

    beforeEach(() => {
      prisma.project.findUnique.mockResolvedValue(project("ADMIN"));
      prisma.workspace.findUnique.mockResolvedValue(workspaceRow());
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.create.mockImplementation((args: { data: Record<string, unknown> }) =>
        roomRow(args.data),
      );
      prisma.room.update.mockImplementation((args: { data: Record<string, unknown> }) =>
        pluginRoomRow(args.data),
      );
    });

    it("gives a new member cursor rows on plugin rooms without asking about installs", async () => {
      const stored = [
        { id: "chat", kind: "CHAT", lastMessageSequence: 4 },
        { id: "disabled-board", kind: "PLUGIN", lastMessageSequence: 0 },
        { id: "private", kind: "PRIVATE", lastMessageSequence: 2 },
      ];
      prisma.room.findMany.mockImplementation((args: { where: { kind: { in: string[] } } }) =>
        stored.filter((room) => args.where.kind.in.includes(room.kind)),
      );

      await createWorkspaceParticipantsForMember(
        prisma as unknown as Prisma.TransactionClient,
        "user-2",
        "project-1",
      );

      expect(prisma.roomParticipant.createMany).toHaveBeenCalledWith({
        data: [
          { roomId: "chat", userId: "user-2", lastReadSequence: 4 },
          { roomId: "disabled-board", userId: "user-2", lastReadSequence: 0 },
        ],
        skipDuplicates: true,
      });
      expect(prisma.pluginInstall.findMany).not.toHaveBeenCalled();
    });

    it("creates a room of a registered type with cursor rows", async () => {
      roomTypes.register("board-plugin", "board");
      prisma.membership.findMany.mockResolvedValue([{ userId: "user-1" }, { userId: "user-2" }]);

      const room = await service.createRoom("user-1", "xxx", "dev", board);

      expect(room).toMatchObject({
        kind: "PLUGIN",
        plugin: { id: "board-plugin", type: "board" },
        position: 0,
      });
      expect(prisma.room.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          pluginId: "board-plugin",
          pluginRoomType: "board",
        }) as unknown,
      });
      expect(prisma.roomParticipant.createMany).toHaveBeenCalledWith({
        data: [
          { roomId: "room-1", userId: "user-1", lastReadSequence: 0 },
          { roomId: "room-1", userId: "user-2", lastReadSequence: 0 },
        ],
        skipDuplicates: true,
      });
    });

    it("rejects a type that no running plugin registered", async () => {
      roomTypes.register("kanban-plugin", "board");

      await expect(service.createRoom("user-1", "xxx", "dev", board)).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE,
      });
      expect(defaultStatusForCode(ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE)).toBe(409);
      expect(prisma.room.create).not.toHaveBeenCalled();
    });

    it("leaves the plugin fields of a chat room empty", async () => {
      const room = await service.createRoom("user-1", "xxx", "dev", {
        name: "Dev Chat",
        kind: "CHAT",
      });

      expect(room.plugin).toBeNull();
      expect(prisma.room.create).toHaveBeenCalledWith({
        data: expect.not.objectContaining({ pluginId: expect.anything() as unknown }) as unknown,
      });
    });

    it("appends after a hidden plugin room", async () => {
      const stored = [
        { kind: "CHAT", position: 0 },
        { kind: "PLUGIN", position: 1 },
      ];
      prisma.room.aggregate.mockImplementation((args: { where: { kind: { in: string[] } } }) => ({
        _max: {
          position: Math.max(
            ...stored
              .filter((room) => args.where.kind.in.includes(room.kind))
              .map((room) => room.position),
          ),
        },
      }));

      const room = await service.createRoom("user-1", "xxx", "dev", {
        name: "Dev Chat",
        kind: "CHAT",
      });

      expect(room.position).toBe(2);
    });

    describe("reorder", () => {
      beforeEach(() => {
        prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "board-plugin" }]);
        prisma.room.findMany.mockResolvedValue([
          { id: "a", kind: "CHAT", pluginId: null },
          { id: "h1", kind: "PLUGIN", pluginId: "gone-plugin" },
          { id: "b", kind: "PLUGIN", pluginId: "board-plugin" },
          { id: "h2", kind: "PLUGIN", pluginId: "gone-plugin" },
        ]);
      });

      it("moves hidden rooms after the submitted order, keeping their order", async () => {
        await service.reorderRooms("user-1", "xxx", "dev", { roomIds: ["b", "a"] });

        expect(
          prisma.room.update.mock.calls.map(
            ([args]: [{ where: { id: string }; data: { position: number } }]) => [
              args.where.id,
              args.data.position,
            ],
          ),
        ).toEqual([
          ["b", 0],
          ["a", 1],
          ["h1", 2],
          ["h2", 3],
        ]);
      });

      it.each([[["b", "a", "h1"]], [["h1", "a"]]])(
        "rejects a hidden room id in %j",
        async (roomIds) => {
          await expect(
            service.reorderRooms("user-1", "xxx", "dev", { roomIds }),
          ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
          expect(prisma.room.update).not.toHaveBeenCalled();
        },
      );
    });

    describe("archive and restore", () => {
      const archived = { archivedAt: new Date("2026-01-04T00:00:00.000Z"), position: null };

      it("archives a plugin room without touching its identity", async () => {
        prisma.room.findFirst.mockResolvedValue(pluginRoomRow());
        prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });

        const room = await service.archiveRoom("user-1", "xxx", "dev", "roadmap");

        expect(room).toMatchObject({
          position: null,
          plugin: { id: "board-plugin", type: "board" },
        });
        expect(prisma.room.update).toHaveBeenCalledWith({
          where: { id: "room-1" },
          data: { archivedAt: expect.any(Date) as unknown, position: null },
        });
      });

      it("restores a plugin room to the end", async () => {
        prisma.room.findFirst.mockResolvedValue(pluginRoomRow(archived));
        prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });
        prisma.room.aggregate.mockResolvedValue({ _max: { position: 1 } });

        const room = await service.restoreRoom("user-1", "xxx", "dev", "roadmap");

        expect(room).toMatchObject({ archivedAt: null, position: 2 });
      });

      it.each([
        ["archive", {}],
        ["restore", archived],
      ] as const)("does not find a hidden plugin room to %s", async (action, state) => {
        prisma.room.findFirst.mockResolvedValue(pluginRoomRow(state));
        prisma.pluginInstall.findUnique.mockResolvedValue(null);

        await expect(
          service[`${action}Room`]("user-1", "xxx", "dev", "roadmap"),
        ).rejects.toMatchObject({ code: ErrorCode.ROOM_NOT_FOUND });
        expect(prisma.room.update).not.toHaveBeenCalled();
      });
    });
  });
});
