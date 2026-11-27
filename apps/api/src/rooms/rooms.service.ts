import {
  type AddRoomParticipantInput,
  type CreateGroupRoomInput,
  type Directory,
  type DirectoryDirectRoom,
  type DirectoryQuery,
  ErrorCode,
  type HideRoomInput,
  type MarkRoomReadInput,
  type MuteRoomInput,
  type MentionCandidates,
  type MentionCandidatesQuery,
  type Message,
  type RenameGroupRoomInput,
  type Room,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { allocateSlug, isUniqueViolation, slugifyName } from "../common/slug";
import { type Prisma } from "../generated/prisma/client";
import { MessageFilesService } from "../messages/message-files.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";

import {
  departureOf,
  loadReadableRoom,
  loadVisibleRoom,
  loadWritableRoom,
  PARTICIPANT_ROOM_KINDS,
  PRIVATE_ROOM_NAME,
  type VisibleRoom,
  WORKSPACE_ROOM_KINDS,
} from "./room-access";
import { writeSystemMessage } from "./room-system-messages";
import { countUnreadByRoom } from "./room-unread";
import {
  activeParticipantsInclude,
  groupDisplayName,
  messageAuthorSelect,
  roomDetailInclude,
  toDepartedDirectoryRoom,
  toDepartedRoom,
  toDirectory,
  toDirectoryGroupRoom,
  toDirectoryPrivateRoom,
  toDirectoryWorkspaceRoom,
  toRoom,
} from "./rooms.mapper";

const MAX_SLUG_ATTEMPTS = 20;

const GROUP_SLUG_BASE = "group";

type Db = Prisma.TransactionClient | PrismaService;

type PrivateRoomDetail = Prisma.RoomGetPayload<{ include: typeof roomDetailInclude }>;

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
    private readonly messageFiles: MessageFilesService,
  ) {}

  async directory(
    userId: string,
    query: DirectoryQuery = { includeHidden: false },
  ): Promise<Directory> {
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

    const allParticipations = await this.prisma.roomParticipant.findMany({
      where: { userId, room: { kind: { in: PARTICIPANT_ROOM_KINDS } } },
      include: {
        room: {
          include: { participants: activeParticipantsInclude },
        },
      },
    });
    // A hidden private room may be one the peer opened and never wrote in, so it is never listed.
    const participations = allParticipations.filter(
      (row) => !row.hiddenAt || (query.includeHidden && row.room.kind === "GROUP"),
    );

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
      ...participations
        .filter((row) => !row.leftAt)
        .map((row) => ({
          roomId: row.roomId,
          lastReadSequence: row.lastReadSequence,
        })),
    ];
    const unreadByRoom = await countUnreadByRoom(this.prisma, userId, unreadRooms);

    const directEntries: { room: DirectoryDirectRoom; activityAt: Date }[] = [];
    for (const row of participations) {
      const departure = departureOf(row);
      if (departure) {
        directEntries.push({
          room: toDepartedDirectoryRoom(row.roomId, row, departure),
          activityAt: departure.leftAt,
        });
        continue;
      }
      const unreadCount = unreadByRoom.get(row.roomId) ?? 0;
      const mapped =
        row.room.kind === "PRIVATE"
          ? toDirectoryPrivateRoom(row.room, row, userId, unreadCount)
          : row.room.kind === "GROUP"
            ? toDirectoryGroupRoom(row.room, row, userId, unreadCount)
            : null;
      if (mapped) {
        directEntries.push({ room: mapped, activityAt: row.room.updatedAt });
      }
    }

    directEntries.sort((left, right) => {
      const byActivity = right.activityAt.getTime() - left.activityAt.getTime();
      if (byActivity !== 0) {
        return byActivity;
      }
      return right.room.id.localeCompare(left.room.id);
    });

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
      directRooms: directEntries.map((entry) => entry.room),
    });
  }

  async get(userId: string, roomId: string): Promise<Room> {
    const room = await loadReadableRoom(this.prisma, userId, roomId);
    const departure = departureOf(room.participant);
    if (departure && room.participant) {
      return toDepartedRoom(room, room.participant, departure);
    }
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
      leftAt: null,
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
                  { userId: callerId, lastReadSequence: 0, hiddenAt: null },
                  {
                    userId: targetUserId,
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
        const { row, message } = await this.prisma.$transaction(async (tx) => {
          const users = await tx.user.findMany({
            where: { id: { in: input.userIds } },
            select: { id: true },
          });
          if (users.length !== input.userIds.length) {
            throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
          }

          const slug = await this.claimIndependentSlug(tx, input.name ?? GROUP_SLUG_BASE, reserved);
          const created = await tx.room.create({
            data: {
              name: input.name,
              slug,
              kind: "GROUP",
              participants: {
                create: [userId, ...input.userIds].map((participantId) => ({
                  userId: participantId,
                  lastReadSequence: 0,
                })),
              },
            },
            select: { id: true },
          });
          const createdMessage = await writeSystemMessage(tx, {
            roomId: created.id,
            roomKind: "GROUP",
            authorId: userId,
            event: "GROUP_CREATED",
          });
          const detail = await tx.room.findUniqueOrThrow({
            where: { id: created.id },
            include: roomDetailInclude,
          });
          return { row: detail, message: createdMessage };
        });
        this.realtime.emitDirectoryChanged([userId, ...input.userIds], row.id);
        await this.emitSystemMessage(row.id, message);
        return this.toMappedRoom(row, userId);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
  }

  async renameGroup(userId: string, roomId: string, input: RenameGroupRoomInput): Promise<Room> {
    const room = await loadWritableRoom(this.prisma, userId, roomId);
    this.assertGroup(room);
    if (room.name === input.name) {
      return this.get(userId, room.id);
    }

    const reserved = new Set<string>();
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const locked = await this.lockGroup(tx, room.id, userId);
          if (locked.name === input.name) {
            return null;
          }
          const slug = await this.claimIndependentSlug(tx, input.name ?? GROUP_SLUG_BASE, reserved);
          await tx.room.update({
            where: { id: room.id },
            data: { name: input.name, slug },
          });
          const message = await writeSystemMessage(tx, {
            roomId: room.id,
            roomKind: "GROUP",
            authorId: userId,
            event: "GROUP_RENAMED",
            body: input.name ?? "",
          });
          return { message, participantIds: await this.participantIds(tx, room.id) };
        });
        if (result) {
          this.realtime.emitDirectoryChanged(result.participantIds, room.id);
          await this.emitSystemMessage(room.id, result.message);
        }
        return this.get(userId, room.id);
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
    const room = await loadWritableRoom(this.prisma, userId, roomId);
    this.assertGroup(room);

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true },
    });
    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    let result: { message: Message; participantIds: string[] };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const locked = await this.lockGroup(tx, room.id, userId);
        const existing = await tx.roomParticipant.findUnique({
          where: { roomId_userId: { roomId: room.id, userId: input.userId } },
          select: { id: true, leftAt: true },
        });
        if (existing && !existing.leftAt) {
          throw this.participantExists();
        }
        if (existing) {
          await tx.roomParticipant.update({
            where: { id: existing.id },
            data: {
              leftAt: null,
              leftSequence: null,
              nameAtLeave: null,
              hiddenAt: null,
              mutedAt: null,
              lastReadSequence: locked.lastMessageSequence,
            },
          });
        } else {
          await tx.roomParticipant.create({
            data: {
              roomId: room.id,
              userId: input.userId,
              lastReadSequence: locked.lastMessageSequence,
            },
          });
        }
        const message = await writeSystemMessage(tx, {
          roomId: room.id,
          roomKind: "GROUP",
          authorId: userId,
          event: "PARTICIPANT_ADDED",
          subjectUserId: input.userId,
        });
        return { message, participantIds: await this.participantIds(tx, room.id) };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw this.participantExists();
      }
      throw error;
    }

    this.realtime.emitDirectoryChanged(result.participantIds, room.id);
    await this.emitSystemMessage(room.id, result.message);
    return this.get(userId, room.id);
  }

  async removeParticipant(userId: string, roomId: string, targetUserId: string): Promise<void> {
    const room = await loadWritableRoom(this.prisma, userId, roomId);
    this.assertGroup(room);
    const leaving = targetUserId === userId;

    const result = await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockGroup(tx, room.id, userId);
      const active = await tx.roomParticipant.findMany({
        where: { roomId: room.id, leftAt: null },
        include: { user: { select: messageAuthorSelect } },
      });
      const target = active.find((row) => row.userId === targetUserId);
      if (!target) {
        throw new AppException(ErrorCode.ROOM_PARTICIPANT_NOT_FOUND, {
          detail: "Participant not found.",
        });
      }
      const nameAtLeave = groupDisplayName(locked.name, active, targetUserId);
      const message = await writeSystemMessage(tx, {
        roomId: room.id,
        roomKind: "GROUP",
        authorId: userId,
        event: leaving ? "PARTICIPANT_LEFT" : "PARTICIPANT_REMOVED",
        subjectUserId: leaving ? null : targetUserId,
      });
      await tx.roomParticipant.update({
        where: { id: target.id },
        data: {
          leftAt: new Date(),
          leftSequence: message.sequence,
          lastReadSequence: message.sequence,
          nameAtLeave,
          hiddenAt: null,
        },
      });
      return { message, participantIds: await this.participantIds(tx, room.id) };
    });

    // Before the fan-out, so the departed user does not receive their own departure live.
    this.realtime.removeUserFromRoom(targetUserId, room.id);
    this.realtime.emitDirectoryChanged([...result.participantIds, targetUserId], room.id);
    await this.emitSystemMessage(room.id, result.message);
  }

  async markRead(userId: string, roomId: string, input: MarkRoomReadInput = {}): Promise<Room> {
    const room = await loadReadableRoom(this.prisma, userId, roomId);
    if (departureOf(room.participant)) {
      return this.get(userId, room.id);
    }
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
    const room = await loadReadableRoom(this.prisma, userId, roomId);
    this.assertDirect(room);
    if (room.kind === "GROUP" && input.hidden && !departureOf(room.participant)) {
      throw new AppException(ErrorCode.ROOM_NOT_LEFT, {
        detail: "Only a group you have left can be archived.",
      });
    }
    await this.prisma.roomParticipant.update({
      where: { id: room.participant.id },
      data: { hiddenAt: input.hidden ? new Date() : null },
    });
    return this.get(userId, room.id);
  }

  async mute(userId: string, roomId: string, input: MuteRoomInput): Promise<Room> {
    const room = await loadReadableRoom(this.prisma, userId, roomId);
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
        where: { roomId: room.id, leftAt: null },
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
      user: member.user,
    }));
  }

  private async toMappedRoom(
    room: {
      id: string;
      name: string | null;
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

  /** Updating the room row takes its row lock, so writes to one group run one at a time. */
  private async lockGroup(
    tx: Prisma.TransactionClient,
    roomId: string,
    callerId: string,
  ): Promise<{ name: string | null; lastMessageSequence: number }> {
    const { count } = await tx.room.updateMany({
      where: { id: roomId },
      data: { updatedAt: new Date() },
    });
    const caller =
      count === 0
        ? null
        : await tx.roomParticipant.findUnique({
            where: { roomId_userId: { roomId, userId: callerId } },
            select: { leftAt: true, room: { select: { name: true, lastMessageSequence: true } } },
          });
    if (!caller) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    if (caller.leftAt) {
      throw new AppException(ErrorCode.ROOM_LEFT, { detail: "You have left this group." });
    }
    return caller.room;
  }

  private async participantIds(tx: Prisma.TransactionClient, roomId: string): Promise<string[]> {
    const rows = await tx.roomParticipant.findMany({
      where: { roomId, leftAt: null },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  private participantExists(): AppException {
    return new AppException(ErrorCode.ROOM_PARTICIPANT_EXISTS, {
      detail: "User is already a participant.",
    });
  }

  private async emitSystemMessage(roomId: string, message: Message): Promise<void> {
    this.realtime.emitMessageCreated({
      type: "message.created",
      roomId,
      message,
      threadId: null,
      threadLastActivityAt: null,
    });
    const recipients = await this.prisma.roomParticipant.findMany({
      where: { roomId, userId: { not: message.author.id }, leftAt: null },
      select: { userId: true, lastReadSequence: true },
    });
    await Promise.all(
      recipients.map(async (row) => {
        const unreadByRoom = await countUnreadByRoom(this.prisma, row.userId, [
          { roomId, lastReadSequence: row.lastReadSequence },
        ]);
        this.realtime.emitToUser(row.userId, {
          type: "room.unread.updated",
          roomId,
          unreadCount: unreadByRoom.get(roomId) ?? 0,
          lastMessageSequence: message.sequence,
          mentioned: false,
        });
      }),
    );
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
