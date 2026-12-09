import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginLookupsService } from "../../src/plugin-lookups/plugin-lookups.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

type Role = "USER" | "ADMIN" | "BOT";

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | null;
  role: Role;
}

interface ListRow {
  id: string;
  createdAt: Date;
  user: UserRow;
}

interface MembershipRow extends ListRow {
  projectId: string;
  role: "ADMIN" | "MEMBER";
}

interface ParticipantRow extends ListRow {
  roomId: string;
  leftAt: Date | null;
}

interface PageArgs {
  take: number;
  cursor?: { id: string };
  skip?: number;
}

function user(id: string, overrides: Partial<UserRow> = {}): UserRow {
  return {
    id,
    email: `${id}@example.com`,
    name: id.toUpperCase(),
    avatarUpdatedAt: null,
    role: "USER",
    ...overrides,
  };
}

function at(second: number): Date {
  return new Date(Date.UTC(2026, 11, 9, 10, 0, second));
}

/** Applies the `createdAt`, `id` order and Prisma's `cursor`, `skip` and `take` to fixture rows. */
function prismaPage<T extends ListRow>(rows: T[], { take, cursor, skip = 0 }: PageArgs): T[] {
  const sorted = [...rows].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1),
  );
  const start = cursor ? sorted.findIndex((row) => row.id === cursor.id) : 0;
  return start < 0 ? [] : sorted.slice(start + skip, start + skip + take);
}

function codeOf(error: unknown): string | undefined {
  return error instanceof AppException ? error.code : undefined;
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

describe("PluginLookupsService", () => {
  const prisma = {
    user: { findMany: jest.fn(), findFirst: jest.fn() },
    project: { findUnique: jest.fn() },
    membership: { findMany: jest.fn() },
    room: { findUnique: jest.fn() },
    roomParticipant: { findMany: jest.fn() },
    pluginInstall: { findUnique: jest.fn() },
  };
  const service = new PluginLookupsService(prisma as unknown as PrismaService);
  let memberships: MembershipRow[];
  let participants: ParticipantRow[];

  const chatRoom = {
    id: "r1",
    kind: "CHAT",
    name: "general",
    archivedAt: null,
    pluginId: null,
    pluginRoomType: null,
    workspace: { projectId: "p1" },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    memberships = [];
    participants = [];
    prisma.project.findUnique.mockResolvedValue({ id: "p1" });
    prisma.membership.findMany.mockImplementation(
      ({ where, ...page }: { where: { projectId: string } } & PageArgs) =>
        Promise.resolve(
          prismaPage(
            memberships.filter((row) => row.projectId === where.projectId),
            page,
          ),
        ),
    );
    prisma.roomParticipant.findMany.mockImplementation(
      ({ where, ...page }: { where: { roomId: string } } & PageArgs) =>
        Promise.resolve(
          prismaPage(
            participants.filter((row) => row.roomId === where.roomId && row.leftAt === null),
            page,
          ),
        ),
    );
  });

  function member(id: string, second: number, role: "ADMIN" | "MEMBER" = "MEMBER"): MembershipRow {
    return { id: `m-${id}`, createdAt: at(second), projectId: "p1", role, user: user(id) };
  }

  function participant(id: string, second: number, leftAt: Date | null = null): ParticipantRow {
    return { id: `rp-${id}`, createdAt: at(second), roomId: "g1", leftAt, user: user(id) };
  }

  describe("user result shape", () => {
    it("maps a regular user to exactly the public fields", async () => {
      prisma.user.findMany.mockResolvedValue([
        user("u1", { email: "ada@example.com", name: "Ada" }),
      ]);

      await expect(service.lookupUsers(["u1"])).resolves.toEqual([
        { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, bot: false },
      ]);
    });

    it("marks a persona user as a bot and serializes the avatar time", async () => {
      prisma.user.findMany.mockResolvedValue([
        user("bot1", { role: "BOT", name: null, avatarUpdatedAt: at(5) }),
      ]);

      const [result] = await service.lookupUsers(["bot1"]);

      expect(result).toMatchObject({ bot: true, name: null, avatarUpdatedAt: at(5).toISOString() });
    });
  });

  describe("lookupUsers", () => {
    it("keeps the given order, skips unknown ids and returns each user once", async () => {
      prisma.user.findMany.mockResolvedValue([user("u1"), user("u2")]);

      const result = await service.lookupUsers(["u2", "missing", "u1", "u2"]);

      expect(result.map((row) => row.id)).toEqual(["u2", "u1"]);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ["u2", "missing", "u1"] } } }),
      );
    });

    it.each([
      ["no ids", []],
      ["101 ids", Array.from({ length: 101 }, (_, index) => `u${index}`)],
      ["an empty id", [""]],
      ["a non-string id", [1]],
      ["a string instead of an array", "u1"],
    ])("rejects %s", async (_name, ids) => {
      expect(codeOf(await rejection(service.lookupUsers(ids)))).toBe(ErrorCode.VALIDATION_FAILED);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });
  });

  describe("searchUsers", () => {
    it("matches name or email without excluding anyone and includes personas", async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.findMany.mockResolvedValue([user("u2"), user("bot1", { role: "BOT" })]);

      const result = await service.searchUsers(" ada ");

      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "ada" } }),
      );
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: "ada", mode: "insensitive" } },
              { email: { contains: "ada", mode: "insensitive" } },
            ],
          },
          orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }, { id: "asc" }],
          take: 20,
        }),
      );
      expect(result.map((row) => [row.id, row.bot])).toEqual([
        ["u2", false],
        ["bot1", true],
      ]);
    });

    it("returns only the user whose id equals the query", async () => {
      prisma.user.findFirst.mockResolvedValue(user("u1"));

      const result = await service.searchUsers("u1");

      expect(result.map((row) => row.id)).toEqual(["u1"]);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it.each([" a ", "a".repeat(121), 42])("rejects the query %p", async (query) => {
      expect(codeOf(await rejection(service.searchUsers(query)))).toBe(ErrorCode.VALIDATION_FAILED);
    });
  });

  describe("getProject", () => {
    it("returns the project fields", async () => {
      const project = { id: "p1", name: "Acme", slug: "acme", description: null };
      prisma.project.findUnique.mockResolvedValue(project);

      await expect(service.getProject("p1")).resolves.toEqual(project);
    });

    it("returns null for an unknown project", async () => {
      prisma.project.findUnique.mockResolvedValue(null);

      await expect(service.getProject("missing")).resolves.toBeNull();
    });

    it("rejects an empty id", async () => {
      expect(codeOf(await rejection(service.getProject("")))).toBe(ErrorCode.VALIDATION_FAILED);
    });
  });

  describe("listProjectMembers", () => {
    it("lists members in join order with their role", async () => {
      memberships = [member("u2", 2), member("u1", 1, "ADMIN")];

      const result = await service.listProjectMembers("p1");

      expect(result.data.map((row) => [row.id, row.role])).toEqual([
        ["u1", "ADMIN"],
        ["u2", "MEMBER"],
      ]);
      expect(result).toMatchObject({ hasMore: false, nextCursor: null });
    });

    it("rejects an unknown project with PROJECT_NOT_FOUND as the message", async () => {
      prisma.project.findUnique.mockResolvedValue(null);

      const error = await rejection(service.listProjectMembers("missing"));

      expect(codeOf(error)).toBe(ErrorCode.PROJECT_NOT_FOUND);
      expect((error as Error).message).toBe("PROJECT_NOT_FOUND");
    });

    it("pages 70 members as 50 then 20", async () => {
      memberships = Array.from({ length: 70 }, (_, index) => member(`u${index}`, index));

      const first = await service.listProjectMembers("p1");
      const second = await service.listProjectMembers("p1", { cursor: first.nextCursor ?? "" });

      expect(first.data).toHaveLength(50);
      expect(first.hasMore).toBe(true);
      expect(second.data).toHaveLength(20);
      expect(second).toMatchObject({ hasMore: false, nextCursor: null });
      expect(new Set([...first.data, ...second.data].map((row) => row.id)).size).toBe(70);
    });

    it("uses the last membership id as the cursor and continues after it", async () => {
      memberships = [member("u1", 1), member("u2", 2), member("u3", 3)];

      const first = await service.listProjectMembers("p1", { limit: 2 });
      const second = await service.listProjectMembers("p1", { limit: 2, cursor: "m-u2" });

      expect(first.nextCursor).toBe("m-u2");
      expect(prisma.membership.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ cursor: { id: "m-u2" }, skip: 1, take: 3 }),
      );
      expect(second.data.map((row) => row.id)).toEqual(["u3"]);
    });

    it("orders members that joined at the same time by membership id", async () => {
      memberships = [
        { ...member("u2", 1), id: "m-b" },
        { ...member("u1", 1), id: "m-a" },
        { ...member("u3", 1), id: "m-c" },
      ];

      const first = await service.listProjectMembers("p1", { limit: 2 });
      const second = await service.listProjectMembers("p1", {
        limit: 2,
        cursor: first.nextCursor ?? "",
      });

      expect([...first.data, ...second.data].map((row) => row.id)).toEqual(["u1", "u2", "u3"]);
    });

    it.each([
      ["limit 0", { limit: 0 }],
      ["limit 101", { limit: 101 }],
      ["an empty cursor", { cursor: "" }],
      ["a page that is not an object", "next"],
    ])("rejects %s", async (_name, page) => {
      expect(codeOf(await rejection(service.listProjectMembers("p1", page)))).toBe(
        ErrorCode.VALIDATION_FAILED,
      );
      expect(prisma.membership.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getRoom", () => {
    it("reads a chat room with its project", async () => {
      prisma.room.findUnique.mockResolvedValue(chatRoom);

      await expect(service.getRoom("r1")).resolves.toEqual({
        id: "r1",
        kind: "CHAT",
        name: "general",
        archived: false,
        projectId: "p1",
        plugin: null,
      });
    });

    it("reads an unnamed group room without a project", async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...chatRoom,
        id: "g1",
        kind: "GROUP",
        name: null,
        workspace: null,
      });

      await expect(service.getRoom("g1")).resolves.toMatchObject({ name: null, projectId: null });
    });

    it("reads a visible plugin room with its plugin identity", async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...chatRoom,
        id: "r5",
        kind: "PLUGIN",
        pluginId: "board-plugin",
        pluginRoomType: "board",
      });
      prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });

      await expect(service.getRoom("r5")).resolves.toMatchObject({
        kind: "PLUGIN",
        plugin: { id: "board-plugin", type: "board" },
      });
    });

    it("reads an archived room as archived", async () => {
      prisma.room.findUnique.mockResolvedValue({ ...chatRoom, archivedAt: at(1) });

      await expect(service.getRoom("r1")).resolves.toMatchObject({ archived: true });
    });

    it("returns null for a private room, a hidden plugin room and an unknown room", async () => {
      prisma.room.findUnique.mockResolvedValueOnce({
        ...chatRoom,
        kind: "PRIVATE",
        workspace: null,
      });
      await expect(service.getRoom("d1")).resolves.toBeNull();

      prisma.room.findUnique.mockResolvedValueOnce({
        ...chatRoom,
        kind: "PLUGIN",
        pluginId: "off-plugin",
        pluginRoomType: "board",
      });
      prisma.pluginInstall.findUnique.mockResolvedValueOnce({ enabled: false });
      await expect(service.getRoom("r6")).resolves.toBeNull();

      prisma.room.findUnique.mockResolvedValueOnce(null);
      await expect(service.getRoom("missing")).resolves.toBeNull();
    });
  });

  describe("listRoomParticipants", () => {
    it("lists a group's remaining participants in join order", async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...chatRoom,
        id: "g1",
        kind: "GROUP",
        workspace: null,
      });
      participants = [participant("u3", 3), participant("u2", 2, at(9)), participant("u1", 1)];

      const result = await service.listRoomParticipants("g1");

      expect(result.data.map((row) => row.id)).toEqual(["u1", "u3"]);
      expect(result.data[0]).not.toHaveProperty("role");
      expect(prisma.membership.findMany).not.toHaveBeenCalled();
    });

    it("pages a group by participant id", async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...chatRoom,
        id: "g1",
        kind: "GROUP",
        workspace: null,
      });
      participants = [participant("u1", 1), participant("u2", 2), participant("u3", 3)];

      const first = await service.listRoomParticipants("g1", { limit: 2 });
      const second = await service.listRoomParticipants("g1", {
        limit: 2,
        cursor: first.nextCursor ?? "",
      });

      expect(first).toMatchObject({ hasMore: true, nextCursor: "rp-u2" });
      expect(first.data.map((row) => row.id)).toEqual(["u1", "u2"]);
      expect(second).toMatchObject({ hasMore: false, nextCursor: null });
      expect(second.data.map((row) => row.id)).toEqual(["u3"]);
    });

    it("lists the project's members for a workspace room, archived or not", async () => {
      prisma.room.findUnique.mockResolvedValue({ ...chatRoom, archivedAt: at(1) });
      memberships = [member("u2", 2), member("u1", 1, "ADMIN")];

      const result = await service.listRoomParticipants("r1");

      expect(result.data).toEqual([
        { id: "u1", email: "u1@example.com", name: "U1", avatarUpdatedAt: null, bot: false },
        { id: "u2", email: "u2@example.com", name: "U2", avatarUpdatedAt: null, bot: false },
      ]);
      expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
    });

    it.each([
      ["a private room", { ...chatRoom, kind: "PRIVATE", workspace: null }, null],
      [
        "a hidden plugin room",
        { ...chatRoom, kind: "PLUGIN", pluginId: "off-plugin", pluginRoomType: "board" },
        { enabled: false },
      ],
      ["an unknown room", null, null],
    ])("rejects %s with ROOM_NOT_FOUND as the message", async (_name, room, install) => {
      prisma.room.findUnique.mockResolvedValue(room);
      prisma.pluginInstall.findUnique.mockResolvedValue(install);

      const error = await rejection(service.listRoomParticipants("x1"));

      expect(codeOf(error)).toBe(ErrorCode.ROOM_NOT_FOUND);
      expect((error as Error).message).toBe("ROOM_NOT_FOUND");
      expect(prisma.membership.findMany).not.toHaveBeenCalled();
      expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
    });

    it("rejects an empty room id", async () => {
      expect(codeOf(await rejection(service.listRoomParticipants("")))).toBe(
        ErrorCode.VALIDATION_FAILED,
      );
    });
  });
});
