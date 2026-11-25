import {
  createGroupRoomSchema,
  ErrorCode,
  openPrivateRoomParamsSchema,
  privateUserSearchQuerySchema,
  privateUserSearchResponseSchema,
  roomParticipantSchema,
  roomSchema,
} from "@abinest/contracts";

import { type PrismaService } from "../../src/prisma/prisma.service";
import { RoomsController } from "../../src/rooms/rooms.controller";
import { RoomsService } from "../../src/rooms/rooms.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function user(id: string, name: string | null = id) {
  return { id, email: `${id}@example.com`, name, avatarUpdatedAt: null as Date | null };
}

function participant(
  userId: string,
  role: "OWNER" | "MEMBER",
  extras: {
    lastReadAt?: Date | null;
    lastReadSequence?: number;
    hiddenAt?: Date | null;
    mutedAt?: Date | null;
    id?: string;
  } = {},
) {
  return {
    id: extras.id ?? `part-${userId}`,
    roomId: "room-1",
    userId,
    role,
    lastReadAt: extras.lastReadAt ?? null,
    lastReadSequence: extras.lastReadSequence ?? 0,
    hiddenAt: extras.hiddenAt ?? null,
    mutedAt: extras.mutedAt ?? null,
    user: user(userId),
  };
}

function announcementRoom() {
  return {
    id: "room-announce",
    workspaceId: "ws-1",
    name: "Duyurular",
    slug: "duyurular",
    kind: "ANNOUNCEMENT" as const,
    position: 0,
    archivedAt: null as Date | null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt,
    workspace: {
      projectId: "project-1",
      project: { id: "project-1", slug: "xxx" },
    },
  };
}

function chatRoom() {
  return {
    ...announcementRoom(),
    id: "room-chat",
    name: "Genel Chat",
    slug: "genel-chat",
    kind: "CHAT" as const,
  };
}

function privateRoomRow() {
  return {
    id: "priv-1",
    workspaceId: null,
    name: "private",
    slug: "private",
    kind: "PRIVATE" as const,
    position: null as number | null,
    archivedAt: null as Date | null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt,
    workspace: null,
    participants: [participant("user-a", "MEMBER"), participant("user-b", "MEMBER")],
  };
}

function groupRoomRow(
  participants = [
    participant("user-a", "OWNER"),
    participant("user-b", "MEMBER"),
    participant("user-c", "MEMBER"),
  ],
) {
  return {
    id: "group-1",
    workspaceId: null,
    name: "Sprint",
    slug: "sprint",
    kind: "GROUP" as const,
    position: null as number | null,
    archivedAt: null as Date | null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt,
    workspace: null,
    participants,
  };
}

describe("private and group schemas", () => {
  it("accepts private open path params and rejects extras", () => {
    expect(openPrivateRoomParamsSchema.safeParse({ userId: "user-b" }).success).toBe(true);
    expect(openPrivateRoomParamsSchema.safeParse({ userId: "user-b", name: "Ada" }).success).toBe(
      false,
    );
    expect(openPrivateRoomParamsSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a group owner stamp and a null announcement role", () => {
    expect(
      roomParticipantSchema.safeParse({
        userId: "user-a",
        email: "user-a@example.com",
        name: "Ada",
        avatarUpdatedAt: "2026-04-01T00:00:00.000Z",
        role: "OWNER",
      }).success,
    ).toBe(true);
    expect(
      roomParticipantSchema.safeParse({
        userId: "user-b",
        email: "user-b@example.com",
        name: null,
        avatarUpdatedAt: null,
        role: null,
      }).success,
    ).toBe(true);
    expect(
      roomParticipantSchema.safeParse({
        userId: "user-a",
        email: "user-a@example.com",
        name: "Ada",
        role: "OWNER",
      }).success,
    ).toBe(false);
  });

  it("validates private-user search bounds and response shape", () => {
    expect(privateUserSearchQuerySchema.safeParse({ search: "a" }).success).toBe(false);
    expect(privateUserSearchQuerySchema.safeParse({ search: "  ad  " }).success).toBe(true);
    expect(privateUserSearchQuerySchema.parse({ search: "  ad  " }).search).toBe("ad");
    expect(privateUserSearchQuerySchema.safeParse({ search: "x".repeat(121) }).success).toBe(false);

    const room = roomSchema.parse({
      id: "priv-1",
      name: "private",
      slug: "private",
      kind: "PRIVATE",
      workspaceId: null,
      projectSlug: null,
      archivedAt: null,
      hiddenAt: null,
      lastReadAt: null,
      unreadCount: 0,
      lastReadSequence: 0,
      lastMessageSequence: 0,
      mutedAt: null,
      otherUser: {
        id: "user-b",
        email: "user-b@example.com",
        name: "user-b",
        avatarUpdatedAt: null,
      },
      participants: [
        {
          userId: "user-a",
          email: "user-a@example.com",
          name: "user-a",
          avatarUpdatedAt: null,
          role: "MEMBER",
        },
        {
          userId: "user-b",
          email: "user-b@example.com",
          name: "user-b",
          avatarUpdatedAt: null,
          role: "MEMBER",
        },
      ],
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-03T00:00:00.000Z",
    });

    expect(
      privateUserSearchResponseSchema.safeParse({
        data: [
          {
            user: {
              id: "user-b",
              email: "user-b@example.com",
              name: "Ada",
              avatarUpdatedAt: null,
            },
            room: null,
          },
          {
            user: {
              id: "user-c",
              email: "user-c@example.com",
              name: null,
              avatarUpdatedAt: "2026-01-04T00:00:00.000Z",
            },
            room,
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("requires two unique other user ids for a group", () => {
    expect(createGroupRoomSchema.safeParse({ name: "Sprint", userIds: ["b"] }).success).toBe(false);
    expect(createGroupRoomSchema.safeParse({ name: "Sprint", userIds: ["b", "b"] }).success).toBe(
      false,
    );
    expect(createGroupRoomSchema.safeParse({ name: "Sprint", userIds: ["b", "c"] }).success).toBe(
      true,
    );
    expect(
      createGroupRoomSchema.safeParse({ name: "Sprint", userIds: ["b", "c"], slug: "sprint" })
        .success,
    ).toBe(false);
  });
});

describe("RoomsService", () => {
  const prisma = {
    membership: { findMany: jest.fn(), findUnique: jest.fn() },
    room: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    roomParticipant: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    message: { groupBy: jest.fn() },
    user: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  };

  const realtime = {
    emitToUser: jest.fn(),
    emitMessageCreated: jest.fn(),
    emitDirectoryChanged: jest.fn(),
  };
  const service = new RoomsService(prisma as unknown as PrismaService, realtime as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.message.groupBy.mockResolvedValue([]);
  });

  function stubWorkspaceVisibility(
    room: ReturnType<typeof announcementRoom> | ReturnType<typeof chatRoom> = announcementRoom(),
  ) {
    prisma.room.findUnique.mockResolvedValue(room);
    prisma.membership.findUnique.mockResolvedValue({
      role: "MEMBER",
      projectId: "project-1",
      userId: "user-a",
    });
    prisma.roomParticipant.findUnique.mockResolvedValue(
      participant("user-a", "MEMBER", { lastReadSequence: 0 }),
    );
  }

  function stubParticipantVisibility(
    room: ReturnType<typeof privateRoomRow> | ReturnType<typeof groupRoomRow>,
    mine: ReturnType<typeof participant>,
  ) {
    prisma.room.findUnique.mockResolvedValue(room);
    prisma.roomParticipant.findUnique.mockResolvedValue(mine);
    prisma.roomParticipant.findMany.mockResolvedValue(room.participants);
  }

  it("nests membership projects and omits foreign projects", async () => {
    prisma.membership.findMany.mockResolvedValue([
      {
        role: "MEMBER",
        project: {
          id: "project-1",
          name: "XXX",
          slug: "xxx",
          workspaces: [
            {
              id: "ws-1",
              name: "Genel",
              slug: "genel",
              position: 0,
              rooms: [announcementRoom(), chatRoom()],
            },
          ],
        },
      },
    ]);
    prisma.roomParticipant.findMany.mockResolvedValue([]);

    const directory = await service.directory("user-a");

    expect(directory.projects).toHaveLength(1);
    expect(directory.projects[0]?.name).toBe("XXX");
    expect(directory.projects[0]?.workspaces[0]?.rooms.map((room) => room.kind)).toEqual([
      "ANNOUNCEMENT",
      "CHAT",
    ]);
    expect(prisma.membership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-a" } }),
    );
  });

  it("shows the other user for a private room and keeps hidden rooms", async () => {
    prisma.membership.findMany.mockResolvedValue([]);
    prisma.roomParticipant.findMany.mockResolvedValue([
      {
        hiddenAt: new Date("2026-02-01T00:00:00.000Z"),
        lastReadAt: null,
        lastReadSequence: 0,
        roomId: "priv-1",
        room: privateRoomRow(),
      },
    ]);

    const directory = await service.directory("user-a");

    expect(directory.privateRooms).toHaveLength(1);
    expect(directory.privateRooms[0]?.kind).toBe("PRIVATE");
    expect(directory.privateRooms[0]?.otherUser.id).toBe("user-b");
    expect(directory.privateRooms[0]?.otherUser).not.toMatchObject({ name: "private" });
    expect(directory.privateRooms[0]?.hiddenAt).toBe("2026-02-01T00:00:00.000Z");
  });

  it("orders private rooms by latest activity then id", async () => {
    const older = {
      ...privateRoomRow(),
      id: "priv-old",
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      participants: [participant("user-a", "MEMBER"), participant("user-c", "MEMBER")],
    };
    const newer = {
      ...privateRoomRow(),
      id: "priv-new",
      updatedAt: new Date("2026-02-01T00:00:00.000Z"),
      participants: [participant("user-a", "MEMBER"), participant("user-b", "MEMBER")],
    };
    prisma.membership.findMany.mockResolvedValue([]);
    prisma.roomParticipant.findMany.mockResolvedValue([
      {
        hiddenAt: null,
        lastReadAt: null,
        lastReadSequence: 0,
        roomId: older.id,
        room: older,
      },
      {
        hiddenAt: null,
        lastReadAt: null,
        lastReadSequence: 0,
        roomId: newer.id,
        room: newer,
      },
    ]);

    const directory = await service.directory("user-a");

    expect(directory.privateRooms.map((room) => room.id)).toEqual(["priv-new", "priv-old"]);
  });

  it("exposes private search and put open routes", () => {
    expect(Object.getOwnPropertyNames(RoomsController.prototype)).toEqual(
      expect.arrayContaining(["searchPrivate", "openPrivate", "directory", "get"]),
    );
  });

  it("locks private-pair users in canonical id order", async () => {
    prisma.user.findUnique.mockResolvedValue(user("user-b"));
    prisma.roomParticipant.findMany.mockResolvedValue([]);
    prisma.room.findMany.mockResolvedValue([]);
    prisma.room.create.mockResolvedValue(privateRoomRow());
    const order: string[] = [];
    prisma.$queryRaw.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join("?");
      if (sql.includes("FOR UPDATE") && typeof values[0] === "string") {
        order.push(values[0]);
      }
      return [];
    });

    await service.openPrivate("user-b", "user-a");

    expect(order).toEqual(["user-a", "user-b"]);
  });

  it("omits private rooms the caller does not participate in", async () => {
    prisma.membership.findMany.mockResolvedValue([]);
    prisma.roomParticipant.findMany.mockResolvedValue([]);

    const directory = await service.directory("user-c");

    expect(directory.privateRooms).toEqual([]);
    expect(prisma.roomParticipant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-c", room: { kind: { in: ["PRIVATE", "GROUP"] } } },
      }),
    );
  });

  it("creates a private room with the peer hidden", async () => {
    prisma.user.findUnique.mockResolvedValue(user("user-b"));
    prisma.roomParticipant.findMany.mockResolvedValue([]);
    prisma.room.findMany.mockResolvedValue([]);
    prisma.room.create.mockResolvedValue(privateRoomRow());

    const room = await service.openPrivate("user-a", "user-b");

    expect(room.kind).toBe("PRIVATE");
    expect(room.participants).toHaveLength(2);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.room.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: "private",
          kind: "PRIVATE",
          participants: {
            create: [
              {
                userId: "user-a",
                role: "MEMBER",
                lastReadSequence: 0,
                hiddenAt: null,
              },
              {
                userId: "user-b",
                role: "MEMBER",
                lastReadSequence: 0,
                hiddenAt: expect.any(Date) as Date,
              },
            ],
          },
        }) as unknown,
      }),
    );
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-a"], "priv-1");
  });

  it("reuses an existing private room instead of adding a third participant", async () => {
    prisma.user.findUnique.mockResolvedValue(user("user-a"));
    prisma.roomParticipant.findMany.mockResolvedValue([
      { room: privateRoomRow(), userId: "user-b" },
    ]);

    const room = await service.openPrivate("user-b", "user-a");

    expect(room.id).toBe("priv-1");
    expect(prisma.room.create).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.create).not.toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged).not.toHaveBeenCalled();
  });

  it("clears only the caller's hidden state when reopening", async () => {
    const hidden = privateRoomRow();
    hidden.participants = [
      participant("user-a", "MEMBER", { hiddenAt: null }),
      participant("user-b", "MEMBER", { hiddenAt: new Date("2026-02-01T00:00:00.000Z") }),
    ];
    prisma.user.findUnique.mockResolvedValue(user("user-a"));
    prisma.roomParticipant.findMany.mockResolvedValue([{ room: hidden, userId: "user-b" }]);
    prisma.room.findUniqueOrThrow.mockResolvedValue(privateRoomRow());

    const room = await service.openPrivate("user-b", "user-a");

    expect(room.id).toBe("priv-1");
    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-user-b" },
      data: { hiddenAt: null },
    });
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-b"], "priv-1");
  });

  it("searches users without writing rooms", async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([user("user-b", "Ada")]);
    prisma.roomParticipant.findMany.mockResolvedValue([]);

    const result = await service.searchPrivateUsers("user-a", { search: "ada" });

    expect(result.data).toEqual([
      {
        user: {
          id: "user-b",
          email: "user-b@example.com",
          name: "Ada",
          avatarUpdatedAt: null,
        },
        room: null,
      },
    ]);
    expect(prisma.room.create).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.update).not.toHaveBeenCalled();
  });

  it("returns an exact id match with an existing private room", async () => {
    prisma.user.findFirst.mockResolvedValue(user("user-b", "Ada"));
    prisma.roomParticipant.findMany.mockResolvedValue([
      { room: privateRoomRow(), userId: "user-a" },
    ]);

    const result = await service.searchPrivateUsers("user-a", { search: "user-b" });

    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.user.id).toBe("user-b");
    expect(result.data[0]?.room?.id).toBe("priv-1");
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it("rejects opening a private room with the caller", async () => {
    await expect(service.openPrivate("user-a", "user-a")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("rejects an unknown private-room target", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.openPrivate("user-a", "missing")).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
    });
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("rejects adding a participant on a private room", async () => {
    stubParticipantVisibility(privateRoomRow(), participant("user-a", "MEMBER"));

    await expect(
      service.addParticipant("user-a", "priv-1", { userId: "user-c" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_KIND_INVALID });
    expect(prisma.roomParticipant.create).not.toHaveBeenCalled();
  });

  it("creates a group with the caller as owner", async () => {
    prisma.user.findMany.mockResolvedValue([{ id: "user-b" }, { id: "user-c" }]);
    prisma.room.findMany.mockResolvedValue([]);
    prisma.room.create.mockResolvedValue(groupRoomRow());

    const room = await service.createGroup("user-a", {
      name: "Sprint",
      userIds: ["user-b", "user-c"],
    });

    expect(room.kind).toBe("GROUP");
    expect(prisma.room.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: "GROUP",
          participants: {
            create: [
              { userId: "user-a", role: "OWNER", lastReadSequence: 0 },
              { userId: "user-b", role: "MEMBER", lastReadSequence: 0 },
              { userId: "user-c", role: "MEMBER", lastReadSequence: 0 },
            ],
          },
        }) as unknown,
      }),
    );
  });

  it("allows a second group with the same people", async () => {
    prisma.user.findMany.mockResolvedValue([{ id: "user-b" }, { id: "user-c" }]);
    prisma.room.findMany.mockResolvedValue([{ slug: "sprint" }]);
    prisma.room.create.mockResolvedValue({
      ...groupRoomRow(),
      id: "group-2",
      name: "Yemek",
      slug: "yemek",
    });

    const room = await service.createGroup("user-a", {
      name: "Yemek",
      userIds: ["user-b", "user-c"],
    });

    expect(room.id).toBe("group-2");
    expect(prisma.room.create).toHaveBeenCalled();
  });

  it("rejects a group that includes the caller", async () => {
    await expect(
      service.createGroup("user-a", { name: "Sprint", userIds: ["user-a", "user-b"] }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("rejects a group when a listed user is missing", async () => {
    prisma.user.findMany.mockResolvedValue([{ id: "user-b" }]);

    await expect(
      service.createGroup("user-a", { name: "Sprint", userIds: ["user-b", "user-c"] }),
    ).rejects.toMatchObject({ code: ErrorCode.USER_NOT_FOUND });
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("lets an owner add a member", async () => {
    const withD = groupRoomRow([
      participant("user-a", "OWNER"),
      participant("user-b", "MEMBER"),
      participant("user-c", "MEMBER"),
      participant("user-d", "MEMBER"),
    ]);
    stubParticipantVisibility(groupRoomRow(), participant("user-a", "OWNER"));
    prisma.user.findUnique.mockResolvedValue(user("user-d"));
    prisma.roomParticipant.create.mockResolvedValue(participant("user-d", "MEMBER"));
    prisma.room.findUnique.mockResolvedValue(withD);
    prisma.roomParticipant.findMany.mockResolvedValue(withD.participants);

    const room = await service.addParticipant("user-a", "group-1", { userId: "user-d" });

    expect(room.participants.map((row) => row.userId)).toContain("user-d");
    expect(prisma.roomParticipant.create).toHaveBeenCalledWith({
      data: {
        roomId: "group-1",
        userId: "user-d",
        role: "MEMBER",
        lastReadSequence: 0,
      },
    });
  });

  it("rejects a member adding someone else", async () => {
    stubParticipantVisibility(groupRoomRow(), participant("user-b", "MEMBER"));

    await expect(
      service.addParticipant("user-b", "group-1", { userId: "user-d" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_INSUFFICIENT_ROLE });
    expect(prisma.roomParticipant.create).not.toHaveBeenCalled();
  });

  it("lets a member leave", async () => {
    stubParticipantVisibility(groupRoomRow(), participant("user-b", "MEMBER"));
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-b", "MEMBER"))
      .mockResolvedValueOnce(participant("user-b", "MEMBER"));

    await service.removeParticipant("user-b", "group-1", "user-b");

    expect(prisma.roomParticipant.delete).toHaveBeenCalled();
    expect(prisma.room.update).not.toHaveBeenCalled();
  });

  it("keeps kind GROUP when two people remain", async () => {
    stubParticipantVisibility(groupRoomRow(), participant("user-a", "OWNER"));
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-a", "OWNER"))
      .mockResolvedValueOnce(participant("user-c", "MEMBER"));

    await service.removeParticipant("user-a", "group-1", "user-c");

    expect(prisma.roomParticipant.delete).toHaveBeenCalled();
    expect(prisma.room.update).not.toHaveBeenCalled();
  });

  it("rejects removing the last owner", async () => {
    stubParticipantVisibility(groupRoomRow(), participant("user-a", "OWNER"));
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-a", "OWNER"))
      .mockResolvedValueOnce(participant("user-a", "OWNER"));
    prisma.roomParticipant.count.mockResolvedValue(1);

    await expect(service.removeParticipant("user-a", "group-1", "user-a")).rejects.toMatchObject({
      code: ErrorCode.ROOM_LAST_OWNER,
    });
    expect(prisma.roomParticipant.delete).not.toHaveBeenCalled();
  });

  it("returns ROOM_NOT_FOUND for a workspace room the caller does not belong to", async () => {
    prisma.room.findUnique.mockResolvedValue(announcementRoom());
    prisma.membership.findUnique.mockResolvedValue(null);

    await expect(service.get("stranger", "room-announce")).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
  });

  it("returns a workspace room for a project member", async () => {
    stubWorkspaceVisibility();
    const stamp = new Date("2026-04-01T00:00:00.000Z");
    prisma.membership.findMany.mockResolvedValue([
      {
        userId: "user-b",
        role: "ADMIN",
        user: { ...user("user-b", "Bob"), avatarUpdatedAt: null },
      },
      {
        userId: "user-a",
        role: "MEMBER",
        user: { ...user("user-a", "Ada"), avatarUpdatedAt: stamp },
      },
    ]);

    const room = await service.get("user-a", "room-announce");

    expect(room.kind).toBe("ANNOUNCEMENT");
    expect(room.projectSlug).toBe("xxx");
    expect(room.hiddenAt).toBeNull();
    expect(room.mutedAt).toBeNull();
    expect(room.participants).toEqual([
      {
        userId: "user-b",
        email: "user-b@example.com",
        name: "Bob",
        avatarUpdatedAt: null,
        role: null,
      },
      {
        userId: "user-a",
        email: "user-a@example.com",
        name: "Ada",
        avatarUpdatedAt: stamp.toISOString(),
        role: null,
      },
    ]);
    expect(room.participants.map((row) => row.userId)).not.toContain("user-c");
    expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
    expect(prisma.membership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId: "project-1" } }),
    );
  });

  it("returns chat participants from project membership", async () => {
    stubWorkspaceVisibility(chatRoom());
    const stamp = new Date("2026-04-01T00:00:00.000Z");
    prisma.membership.findMany.mockResolvedValue([
      {
        userId: "user-b",
        role: "ADMIN",
        user: { ...user("user-b", "Bob"), avatarUpdatedAt: null },
      },
      {
        userId: "user-a",
        role: "MEMBER",
        user: { ...user("user-a", "Ada"), avatarUpdatedAt: stamp },
      },
    ]);

    const room = await service.get("user-a", "room-chat");

    expect(room.kind).toBe("CHAT");
    expect(room.participants).toEqual([
      {
        userId: "user-b",
        email: "user-b@example.com",
        name: "Bob",
        avatarUpdatedAt: null,
        role: null,
      },
      {
        userId: "user-a",
        email: "user-a@example.com",
        name: "Ada",
        avatarUpdatedAt: stamp.toISOString(),
        role: null,
      },
    ]);
    expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
    expect(prisma.membership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId: "project-1" } }),
    );
  });

  it("returns group participants with avatar stamps in query order", async () => {
    const stamp = new Date("2026-04-01T00:00:00.000Z");
    const ada = participant("user-a", "OWNER");
    ada.user = { ...ada.user, name: "Ada", avatarUpdatedAt: stamp };
    const zed = participant("user-z", "MEMBER");
    zed.user = { ...zed.user, name: null, avatarUpdatedAt: null };
    stubParticipantVisibility(groupRoomRow([ada, zed]), ada);

    const room = await service.get("user-a", "group-1");

    expect(prisma.roomParticipant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { user: { name: { sort: "asc", nulls: "last" } } },
          { user: { email: "asc" } },
          { userId: "asc" },
        ],
      }),
    );
    expect(room.participants).toEqual([
      {
        userId: "user-a",
        email: "user-a@example.com",
        name: "Ada",
        avatarUpdatedAt: stamp.toISOString(),
        role: "OWNER",
      },
      {
        userId: "user-z",
        email: "user-z@example.com",
        name: null,
        avatarUpdatedAt: null,
        role: "MEMBER",
      },
    ]);
  });

  it("marks only the caller's lastReadAt and lastReadSequence", async () => {
    const readAt = new Date("2026-03-01T00:00:00.000Z");
    const roomRow = { ...privateRoomRow(), lastMessageSequence: 3 };
    stubParticipantVisibility(roomRow, participant("user-a", "MEMBER", { id: "part-a" }));
    prisma.roomParticipant.update.mockResolvedValue(
      participant("user-a", "MEMBER", {
        id: "part-a",
        lastReadAt: readAt,
        lastReadSequence: 3,
      }),
    );
    prisma.roomParticipant.findMany.mockResolvedValue([
      participant("user-a", "MEMBER", { lastReadAt: readAt, lastReadSequence: 3 }),
      participant("user-b", "MEMBER"),
    ]);

    const room = await service.markRead("user-a", "priv-1");

    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-a" },
      data: {
        lastReadSequence: 3,
        lastReadAt: expect.any(Date) as Date,
      },
    });
    expect(room.lastReadAt).toBe(readAt.toISOString());
    expect(room.lastReadSequence).toBe(3);
    expect(room.participants.find((row) => row.userId === "user-b")).toBeDefined();
  });

  it("hides a group room without deleting it", async () => {
    const hiddenAt = new Date("2026-03-02T00:00:00.000Z");
    stubParticipantVisibility(groupRoomRow(), participant("user-a", "OWNER", { id: "part-a" }));
    prisma.roomParticipant.update.mockResolvedValue(
      participant("user-a", "OWNER", { id: "part-a", hiddenAt }),
    );
    prisma.roomParticipant.findMany.mockResolvedValue([
      participant("user-a", "OWNER", { hiddenAt }),
      participant("user-b", "MEMBER"),
      participant("user-c", "MEMBER"),
    ]);

    const room = await service.markHidden("user-a", "group-1", { hidden: true });

    expect(prisma.room.delete).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-a" },
      data: { hiddenAt: expect.any(Date) as Date },
    });
    expect(room.hiddenAt).toBe(hiddenAt.toISOString());
  });

  it("rejects hide on a workspace room but allows mark-read", async () => {
    const roomRow = { ...announcementRoom(), lastMessageSequence: 2 };
    stubWorkspaceVisibility(roomRow);
    prisma.roomParticipant.update.mockResolvedValue(
      participant("user-a", "MEMBER", { lastReadSequence: 2 }),
    );
    prisma.roomParticipant.findUnique.mockResolvedValue(
      participant("user-a", "MEMBER", { lastReadSequence: 2 }),
    );

    await expect(
      service.markHidden("user-a", "room-announce", { hidden: true }),
    ).rejects.toMatchObject({
      code: ErrorCode.ROOM_KIND_INVALID,
    });

    const room = await service.markRead("user-a", "room-announce");
    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-user-a" },
      data: { lastReadSequence: 2 },
    });
    expect(room.lastReadSequence).toBe(2);
  });

  it("mutes and unmutes only the caller and emits a personal mute event", async () => {
    const mutedAt = new Date("2026-05-01T00:00:00.000Z");
    stubWorkspaceVisibility(chatRoom());
    prisma.membership.findMany.mockResolvedValue([]);
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-a", "MEMBER", { mutedAt: null }))
      .mockResolvedValue(participant("user-a", "MEMBER", { mutedAt }));

    const muted = await service.mute("user-a", "room-chat", { muted: true });

    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-user-a" },
      data: { mutedAt: expect.any(Date) as Date },
    });
    expect(muted.mutedAt).toBe(mutedAt.toISOString());
    expect(muted.hiddenAt).toBeNull();
    expect(realtime.emitToUser).toHaveBeenCalledWith("user-a", {
      type: "room.mute.updated",
      roomId: "room-chat",
      mutedAt: mutedAt.toISOString(),
    });
    expect(realtime.emitToUser).not.toHaveBeenCalledWith("user-b", expect.anything());

    realtime.emitToUser.mockClear();
    prisma.roomParticipant.update.mockClear();
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-a", "MEMBER", { mutedAt }))
      .mockResolvedValue(participant("user-a", "MEMBER", { mutedAt: null }));

    const unmuted = await service.mute("user-a", "room-chat", { muted: false });

    expect(prisma.roomParticipant.update).toHaveBeenCalledWith({
      where: { id: "part-user-a" },
      data: { mutedAt: null },
    });
    expect(unmuted.mutedAt).toBeNull();
    expect(realtime.emitToUser).toHaveBeenCalledWith("user-a", {
      type: "room.mute.updated",
      roomId: "room-chat",
      mutedAt: null,
    });
  });

  it("mutes an announcement and still rejects hide", async () => {
    const mutedAt = new Date("2026-05-02T00:00:00.000Z");
    stubWorkspaceVisibility(announcementRoom());
    prisma.membership.findMany.mockResolvedValue([]);
    prisma.roomParticipant.findUnique
      .mockResolvedValueOnce(participant("user-a", "MEMBER", { mutedAt: null }))
      .mockResolvedValue(participant("user-a", "MEMBER", { mutedAt }));

    const room = await service.mute("user-a", "room-announce", { muted: true });

    expect(room.kind).toBe("ANNOUNCEMENT");
    expect(room.mutedAt).toBe(mutedAt.toISOString());
    expect(room.hiddenAt).toBeNull();
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      "user-a",
      expect.objectContaining({ type: "room.mute.updated", roomId: "room-announce" }),
    );

    realtime.emitToUser.mockClear();
    await expect(
      service.markHidden("user-a", "room-announce", { hidden: true }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_KIND_INVALID });
    expect(realtime.emitToUser).not.toHaveBeenCalled();
  });

  it("emits nothing when the room is unknown", async () => {
    prisma.room.findUnique.mockResolvedValue(null);

    await expect(service.mute("user-a", "missing", { muted: true })).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
    expect(realtime.emitToUser).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.update).not.toHaveBeenCalled();
  });

  it("keeps mutedAt on chat, private, and group directory items", async () => {
    const mutedAt = new Date("2026-05-03T00:00:00.000Z");
    prisma.membership.findMany.mockResolvedValue([
      {
        role: "MEMBER",
        project: {
          id: "project-1",
          name: "XXX",
          slug: "xxx",
          workspaces: [
            {
              id: "ws-1",
              name: "Genel",
              slug: "genel",
              position: 0,
              rooms: [chatRoom()],
            },
          ],
        },
      },
    ]);
    prisma.roomParticipant.findMany
      .mockResolvedValueOnce([
        {
          hiddenAt: null,
          lastReadAt: null,
          lastReadSequence: 0,
          mutedAt,
          roomId: "priv-1",
          room: privateRoomRow(),
        },
        {
          hiddenAt: null,
          lastReadAt: null,
          lastReadSequence: 1,
          mutedAt: null,
          roomId: "group-1",
          room: groupRoomRow(),
        },
      ])
      .mockResolvedValueOnce([{ roomId: "room-chat", lastReadSequence: 0, mutedAt }]);

    const directory = await service.directory("user-a");

    expect(directory.projects[0]?.workspaces[0]?.rooms[0]?.mutedAt).toBe(mutedAt.toISOString());
    expect(directory.privateRooms[0]?.mutedAt).toBe(mutedAt.toISOString());
    expect(directory.groupRooms[0]?.mutedAt).toBeNull();
  });
});
