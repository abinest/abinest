import {
  type AddRoomParticipantInput,
  type CreateGroupRoomInput,
  type Directory,
  type DirectoryGroupRoom,
  type DirectoryPrivateRoom,
  ErrorCode,
  type HideRoomInput,
  type MarkRoomReadInput,
  type MuteRoomInput,
  type MentionCandidates,
  type MentionCandidatesQuery,
  type PrivateUserSearchQuery,
  type PrivateUserSearchResponse,
  type Room,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { allocateSlug, isUniqueViolation, slugifyName } from "../common/slug";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";

import {
  loadVisibleRoom,
  PARTICIPANT_ROOM_KINDS,
  PRIVATE_ROOM_NAME,
  type VisibleRoom,
  WORKSPACE_ROOM_KINDS,
} from "./room-access";
import { countUnreadByRoom } from "./room-unread";
import {
  messageAuthorSelect,
  roomDetailInclude,
  toDirectory,
  toDirectoryGroupRoom,
  toDirectoryPrivateRoom,
  toDirectoryWorkspaceRoom,
  toRoom,
} from "./rooms.mapper";

const MAX_SLUG_ATTEMPTS = 20;
const PRIVATE_USER_SEARCH_LIMIT = 20;

type Db = Prisma.TransactionClient | PrismaService;

type PrivateRoomDetail = Prisma.RoomGetPayload<{ include: typeof roomDetailInclude }>;

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
  ) {}

  async directory(userId: string): Promise<Directory> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { project: { name: "asc" } },
      include: {
        project: {
          include: {
            workspaces: {
              orderBy: { position: "asc" },
              include: {
                rooms: {
                  where: { kind: { in: WORKSPACE_ROOM_KINDS } },
                  orderBy: [{ archivedAt: "asc" }, { position: "asc" }],
                },
              },
            },
          },
        },
      },
    });

    const participations = await this.prisma.roomParticipant.findMany({
      where: { userId, room: { kind: { in: PARTICIPANT_ROOM_KINDS } } },
      include: {
        room: {
          include: {
            participants: { include: { user: { select: messageAuthorSelect } } },
          },
        },
      },
    });

    const workspaceRooms = memberships.flatMap((row) =>
      row.project.workspaces.flatMap((workspace) =>
        workspace.rooms.filter(
          (room): room is typeof room & { kind: "ANNOUNCEMENT" | "CHAT" } =>
            room.kind === "ANNOUNCEMENT" || room.kind === "CHAT",
        ),
      ),
    );

    const workspaceIds = workspaceRooms.map((room) => room.id);
    const workspaceCursors = await this.prisma.roomParticipant.findMany({
      where: { userId, roomId: { in: workspaceIds } },
      select: { roomId: true, lastReadSequence: true, mutedAt: true },
    });
    const cursorByRoom = new Map(workspaceCursors.map((row) => [row.roomId, row] as const));

    const unreadRooms = [
      ...workspaceRooms.map((room) => ({
        roomId: room.id,
        lastReadSequence: cursorByRoom.get(room.id)?.lastReadSequence ?? 0,
      })),
      ...participations.map((row) => ({
        roomId: row.roomId,
        lastReadSequence: row.lastReadSequence,
      })),
    ];
    const unreadByRoom = await countUnreadByRoom(this.prisma, userId, unreadRooms);

    const privateEntries: { room: DirectoryPrivateRoom; updatedAt: Date; id: string }[] = [];
    const groupRooms: DirectoryGroupRoom[] = [];
    for (const row of participations) {
      const unreadCount = unreadByRoom.get(row.roomId) ?? 0;
      if (row.room.kind === "PRIVATE") {
        const mapped = toDirectoryPrivateRoom(row.room, row, userId, unreadCount);
        if (mapped) {
          privateEntries.push({
            room: mapped,
            updatedAt: row.room.updatedAt,
            id: row.room.id,
          });
        }
      } else if (row.room.kind === "GROUP") {
        groupRooms.push(toDirectoryGroupRoom(row.room, row, unreadCount));
      }
    }

    privateEntries.sort((left, right) => {
      const byUpdated = right.updatedAt.getTime() - left.updatedAt.getTime();
      if (byUpdated !== 0) {
        return byUpdated;
      }
      return right.id.localeCompare(left.id);
    });
    const privateRooms = privateEntries.map((entry) => entry.room);

    return toDirectory({
      projects: memberships.map((row) => ({
        role: row.role,
        project: {
          ...row.project,
          workspaces: row.project.workspaces.map((workspace) => ({
            ...workspace,
            rooms: workspace.rooms
              .filter(
                (room): room is typeof room & { kind: "ANNOUNCEMENT" | "CHAT" } =>
                  room.kind === "ANNOUNCEMENT" || room.kind === "CHAT",
              )
              .map((room) =>
                toDirectoryWorkspaceRoom(room, {
                  unreadCount: unreadByRoom.get(room.id) ?? 0,
                  lastReadSequence: cursorByRoom.get(room.id)?.lastReadSequence ?? 0,
                  mutedAt: cursorByRoom.get(room.id)?.mutedAt ?? null,
                }),
              ),
          })),
        },
      })),
      privateRooms,
      groupRooms,
    });
  }

  async get(userId: string, roomId: string): Promise<Room> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    return this.toVisibleRoom(room, userId);
  }

  async listMentionCandidates(
    userId: string,
    roomId: string,
    query: MentionCandidatesQuery,
  ): Promise<MentionCandidates> {
    await loadVisibleRoom(this.prisma, userId, roomId);

    const filter = query.q?.trim() ?? "";
    const take = filter.length > 0 ? 20 : 5;
    const where: Prisma.RoomParticipantWhereInput = {
      roomId,
      userId: { not: userId },
      ...(filter.length > 0
        ? {
            OR: [
              { user: { name: { contains: filter, mode: "insensitive" } } },
              { user: { email: { contains: filter, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.roomParticipant.findMany({
      where,
      include: { user: { select: messageAuthorSelect } },
      orderBy: [{ user: { name: "asc" } }, { userId: "asc" }],
      take,
    });

    return {
      everyone: true,
      users: rows.map((row) => ({
        id: row.user.id,
        email: row.user.email,
        name: row.user.name,
        avatarUpdatedAt: row.user.avatarUpdatedAt?.toISOString() ?? null,
      })),
    };
  }

  async searchPrivateUsers(
    callerId: string,
    query: PrivateUserSearchQuery,
  ): Promise<PrivateUserSearchResponse> {
    const search = query.search.trim();
    const exact = await this.prisma.user.findFirst({
      where: { id: search, NOT: { id: callerId } },
      select: messageAuthorSelect,
    });

    const users = exact
      ? [exact]
      : await this.prisma.user.findMany({
          where: {
            id: { not: callerId },
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
          select: messageAuthorSelect,
          orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }, { id: "asc" }],
          take: PRIVATE_USER_SEARCH_LIMIT,
        });

    if (users.length === 0) {
      return { data: [] };
    }

    const peerIds = users.map((user) => user.id);
    const roomsByPeer = await this.loadPrivateRoomsForPeers(this.prisma, callerId, peerIds);
    const data = await Promise.all(
      users.map(async (user) => {
        const room = roomsByPeer.get(user.id) ?? null;
        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            avatarUpdatedAt: user.avatarUpdatedAt?.toISOString() ?? null,
          },
          room: room ? await this.toMappedRoom(room, callerId) : null,
        };
      }),
    );
    return { data };
  }

  async openPrivate(callerId: string, targetUserId: string): Promise<Room> {
    if (targetUserId === callerId) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "A private room requires another user.",
      });
    }

    const targetExists = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!targetExists) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    const reserved = new Set<string>();
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          await this.lockUsersForPrivatePair(tx, callerId, targetUserId);

          const existing = await this.findPrivateRoom(tx, callerId, targetUserId);
          if (existing) {
            const mine = existing.participants.find((row) => row.userId === callerId);
            let restored = false;
            if (mine?.hiddenAt) {
              await tx.roomParticipant.update({
                where: { id: mine.id },
                data: { hiddenAt: null },
              });
              restored = true;
              const refreshed = await tx.room.findUniqueOrThrow({
                where: { id: existing.id },
                include: roomDetailInclude,
              });
              return { row: refreshed, created: false, restored };
            }
            return { row: existing, created: false, restored };
          }

          const now = new Date();
          const slug = await this.claimIndependentSlug(tx, PRIVATE_ROOM_NAME, reserved);
          const row = await tx.room.create({
            data: {
              name: PRIVATE_ROOM_NAME,
              slug,
              kind: "PRIVATE",
              participants: {
                create: [
                  { userId: callerId, role: "MEMBER", lastReadSequence: 0, hiddenAt: null },
                  {
                    userId: targetUserId,
                    role: "MEMBER",
                    lastReadSequence: 0,
                    hiddenAt: now,
                  },
                ],
              },
            },
            include: roomDetailInclude,
          });
          return { row, created: true, restored: false };
        });

        if (result.created || result.restored) {
          this.realtime.emitDirectoryChanged([callerId], result.row.id);
        }
        return this.toMappedRoom(result.row, callerId);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
  }

  async createGroup(userId: string, input: CreateGroupRoomInput): Promise<Room> {
    if (input.userIds.includes(userId)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Group members must be other users.",
      });
    }

    const reserved = new Set<string>();
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const users = await tx.user.findMany({
            where: { id: { in: input.userIds } },
            select: { id: true },
          });
          if (users.length !== input.userIds.length) {
            throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
          }

          const slug = await this.claimIndependentSlug(tx, input.name, reserved);
          return tx.room.create({
            data: {
              name: input.name,
              slug,
              kind: "GROUP",
              participants: {
                create: [
                  { userId, role: "OWNER", lastReadSequence: 0 },
                  ...input.userIds.map((memberId) => ({
                    userId: memberId,
                    role: "MEMBER" as const,
                    lastReadSequence: 0,
                  })),
                ],
              },
            },
            include: roomDetailInclude,
          });
        });
        this.realtime.emitDirectoryChanged([userId, ...input.userIds], row.id);
        return this.toMappedRoom(row, userId);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
  }

  async addParticipant(
    userId: string,
    roomId: string,
    input: AddRoomParticipantInput,
  ): Promise<Room> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    this.assertGroup(room);
    if (room.participant.role !== "OWNER") {
      throw new AppException(ErrorCode.ROOM_INSUFFICIENT_ROLE, {
        detail: "Group owner role is required.",
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true },
    });
    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    try {
      await this.prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId: input.userId,
          role: "MEMBER",
          lastReadSequence: room.lastMessageSequence,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ErrorCode.ROOM_PARTICIPANT_EXISTS, {
          detail: "User is already a participant.",
        });
      }
      throw error;
    }

    this.realtime.emitDirectoryChanged([input.userId], room.id);
    return this.get(userId, room.id);
  }

  async removeParticipant(userId: string, roomId: string, targetUserId: string): Promise<void> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    this.assertGroup(room);

    const isSelf = targetUserId === userId;
    if (!isSelf && room.participant.role !== "OWNER") {
      throw new AppException(ErrorCode.ROOM_INSUFFICIENT_ROLE, {
        detail: "Group owner role is required.",
      });
    }

    const target = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: targetUserId } },
    });
    if (!target) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    if (!isSelf && target.role !== "MEMBER") {
      throw new AppException(ErrorCode.ROOM_INSUFFICIENT_ROLE, {
        detail: "Group owner role is required.",
      });
    }

    if (target.role === "OWNER") {
      const owners = await this.prisma.roomParticipant.count({
        where: { roomId: room.id, role: "OWNER" },
      });
      if (owners <= 1) {
        throw new AppException(ErrorCode.ROOM_LAST_OWNER, {
          detail: "The last group owner cannot be removed.",
        });
      }
    }

    await this.prisma.roomParticipant.delete({ where: { id: target.id } });
  }

  async markRead(userId: string, roomId: string, input: MarkRoomReadInput = {}): Promise<Room> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    const throughSequence = input.throughSequence ?? room.lastMessageSequence;

    if (throughSequence > room.lastMessageSequence) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "throughSequence cannot exceed the room's latest message sequence.",
      });
    }

    const current = room.participant?.lastReadSequence ?? 0;
    const nextSequence = Math.max(current, throughSequence);
    const isDirect = room.kind === "PRIVATE" || room.kind === "GROUP";
    const now = new Date();

    if (room.participant) {
      await this.prisma.roomParticipant.update({
        where: { id: room.participant.id },
        data: {
          lastReadSequence: nextSequence,
          ...(isDirect ? { lastReadAt: now } : {}),
        },
      });
    } else {
      await this.prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId,
          role: "MEMBER",
          lastReadSequence: nextSequence,
          ...(isDirect ? { lastReadAt: now } : {}),
        },
      });
    }

    const updated = await this.get(userId, room.id);
    this.realtime.emitToUser(userId, {
      type: "room.read.updated",
      roomId: room.id,
      lastReadSequence: updated.lastReadSequence,
      unreadCount: updated.unreadCount,
    });
    return updated;
  }

  async markHidden(userId: string, roomId: string, input: HideRoomInput): Promise<Room> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    this.assertDirect(room);
    await this.prisma.roomParticipant.update({
      where: { id: room.participant.id },
      data: { hiddenAt: input.hidden ? new Date() : null },
    });
    return this.get(userId, room.id);
  }

  async mute(userId: string, roomId: string, input: MuteRoomInput): Promise<Room> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    const current = room.participant?.mutedAt ?? null;
    const next = input.muted ? (current ?? new Date()) : null;
    const changed = (current?.getTime() ?? null) !== (next?.getTime() ?? null);

    if (room.participant) {
      if (changed) {
        await this.prisma.roomParticipant.update({
          where: { id: room.participant.id },
          data: { mutedAt: next },
        });
      }
    } else if (next) {
      await this.prisma.roomParticipant.create({
        data: {
          roomId: room.id,
          userId,
          role: "MEMBER",
          mutedAt: next,
        },
      });
    }

    const updated = await this.get(userId, room.id);
    if (changed || (!room.participant && next !== null)) {
      this.realtime.emitToUser(userId, {
        type: "room.mute.updated",
        roomId: room.id,
        mutedAt: updated.mutedAt,
      });
    }
    return updated;
  }

  private async toVisibleRoom(room: VisibleRoom, userId: string): Promise<Room> {
    const participants = await this.loadRoster(room);
    return this.toMappedRoom({ ...room, participants }, userId);
  }

  private async loadRoster(room: VisibleRoom) {
    const orderBy = [
      { user: { name: { sort: "asc" as const, nulls: "last" as const } } },
      { user: { email: "asc" as const } },
      { userId: "asc" as const },
    ];
    if (room.kind === "PRIVATE" || room.kind === "GROUP") {
      return this.prisma.roomParticipant.findMany({
        where: { roomId: room.id },
        include: { user: { select: messageAuthorSelect } },
        orderBy,
      });
    }
    if (!room.workspace) {
      return [];
    }
    const members = await this.prisma.membership.findMany({
      where: { projectId: room.workspace.projectId },
      include: { user: { select: messageAuthorSelect } },
      orderBy,
    });
    return members.map((member) => ({
      userId: member.userId,
      role: null,
      user: member.user,
    }));
  }

  private async toMappedRoom(
    room: {
      id: string;
      name: string;
      slug: string;
      kind: Room["kind"];
      workspaceId: string | null;
      archivedAt: Date | null;
      lastMessageSequence: number;
      createdAt: Date;
      updatedAt: Date;
      workspace?: { project: { slug: string } } | null;
      participants: {
        userId: string;
        role: "OWNER" | "MEMBER" | null;
        lastReadAt?: Date | null;
        lastReadSequence?: number;
        hiddenAt?: Date | null;
        mutedAt?: Date | null;
        user: { id: string; email: string; name: string | null; avatarUpdatedAt: Date | null };
      }[];
    },
    userId: string,
  ): Promise<Room> {
    const rosterMine = room.participants.find((row) => row.userId === userId);
    const cursorFromRoster = rosterMine?.lastReadSequence === undefined ? undefined : rosterMine;
    const storedCursor = cursorFromRoster
      ? null
      : await this.prisma.roomParticipant.findUnique({
          where: { roomId_userId: { roomId: room.id, userId } },
        });
    const lastReadSequence =
      cursorFromRoster?.lastReadSequence ?? storedCursor?.lastReadSequence ?? 0;
    const cursorRow = cursorFromRoster ?? storedCursor;
    const unreadByRoom = await countUnreadByRoom(this.prisma, userId, [
      { roomId: room.id, lastReadSequence },
    ]);
    return toRoom(room, userId, {
      unreadCount: unreadByRoom.get(room.id) ?? 0,
      lastReadSequence,
      lastReadAt: cursorRow?.lastReadAt ?? null,
      hiddenAt: cursorRow?.hiddenAt ?? null,
      mutedAt: cursorRow?.mutedAt ?? null,
    });
  }

  private async lockUsersForPrivatePair(
    tx: Prisma.TransactionClient,
    callerId: string,
    targetUserId: string,
  ): Promise<void> {
    const [first, second] = [callerId, targetUserId].sort();
    // Lock in canonical order so concurrent A→B and B→A opens serialize.
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${first} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${second} FOR UPDATE`;
  }

  private async loadPrivateRoomsForPeers(
    db: Db,
    callerId: string,
    peerIds: string[],
  ): Promise<Map<string, PrivateRoomDetail>> {
    if (peerIds.length === 0) {
      return new Map();
    }

    const mine = await db.roomParticipant.findMany({
      where: {
        userId: callerId,
        room: { kind: "PRIVATE" },
      },
      include: {
        room: {
          include: roomDetailInclude,
        },
      },
    });

    const peerSet = new Set(peerIds);
    const byPeer = new Map<string, PrivateRoomDetail>();
    for (const row of mine) {
      const participants = row.room.participants;
      if (participants.length !== 2) {
        continue;
      }
      const peer = participants.find((participant) => participant.userId !== callerId);
      if (!peer || !peerSet.has(peer.userId)) {
        continue;
      }
      const previous = byPeer.get(peer.userId);
      if (!previous || this.isPreferredPrivateRoom(row.room, previous)) {
        byPeer.set(peer.userId, row.room);
      }
    }
    return byPeer;
  }

  private isPreferredPrivateRoom(
    candidate: { id: string; updatedAt: Date },
    current: { id: string; updatedAt: Date },
  ): boolean {
    const byUpdated = candidate.updatedAt.getTime() - current.updatedAt.getTime();
    if (byUpdated !== 0) {
      return byUpdated > 0;
    }
    return candidate.id.localeCompare(current.id) > 0;
  }

  private async findPrivateRoom(
    tx: Db,
    userId: string,
    otherUserId: string,
  ): Promise<PrivateRoomDetail | null> {
    const rooms = await this.loadPrivateRoomsForPeers(tx, userId, [otherUserId]);
    return rooms.get(otherUserId) ?? null;
  }

  private async claimIndependentSlug(tx: Db, name: string, reserved: Set<string>): Promise<string> {
    const base = slugifyName(name, "room");
    const rows = await tx.room.findMany({
      where: {
        workspaceId: null,
        OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }],
      },
      select: { slug: true },
    });
    const slug = allocateSlug(base, rows.map((row) => row.slug).concat([...reserved]));
    reserved.add(slug);
    return slug;
  }

  private assertDirect(
    room: VisibleRoom,
  ): asserts room is VisibleRoom & { participant: NonNullable<VisibleRoom["participant"]> } {
    if ((room.kind !== "PRIVATE" && room.kind !== "GROUP") || !room.participant) {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "This action applies only to private and group rooms.",
      });
    }
  }

  private assertGroup(
    room: VisibleRoom,
  ): asserts room is VisibleRoom & { participant: NonNullable<VisibleRoom["participant"]> } {
    if (room.kind !== "GROUP" || !room.participant) {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "This action applies only to group rooms.",
      });
    }
  }
}
