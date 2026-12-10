import {
  buildCursorPage,
  createCursorQuerySchema,
  ErrorCode,
  pluginLookupIdSchema,
  pluginUserIdsSchema,
  pluginUserSearchQuerySchema,
  type PluginMemberPage,
  type PluginProject,
  type PluginRoom,
  type PluginUser,
  type PluginUserPage,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import { type z } from "zod";

import { AppException } from "../common/errors/app.exception";
import { peopleSearchArgs } from "../people/people-search";
import { PrismaService } from "../prisma/prisma.service";
import { isPluginRoomVisible } from "../rooms/room-access";

import {
  pluginUserSelect,
  toPluginMember,
  toPluginRoom,
  toPluginUser,
} from "./plugin-lookups.mapper";

const joinOrder = [{ createdAt: "asc" }, { id: "asc" }] as const;

/**
 * Read-only lookups a plugin worker makes through the host. They read as the plugin, not as a
 * user, so the only limits are the `PRIVATE` room exclusion and the plugin room visibility rule.
 */
@Injectable()
export class PluginLookupsService {
  constructor(private readonly prisma: PrismaService) {}

  async lookupUsers(ids: unknown): Promise<PluginUser[]> {
    const distinct = [
      ...new Set(parse(pluginUserIdsSchema, ids, "Pass 1 to 100 non-empty user ids.")),
    ];
    const users = await this.prisma.user.findMany({
      where: { id: { in: distinct } },
      select: pluginUserSelect,
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    return distinct.flatMap((id) => {
      const user = byId.get(id);
      return user ? [toPluginUser(user)] : [];
    });
  }

  async searchUsers(query: unknown): Promise<PluginUser[]> {
    const search = parse(
      pluginUserSearchQuerySchema,
      query,
      "The search must be 2 to 120 characters after trimming.",
    );
    const { exact, match } = peopleSearchArgs(search);
    const exactUser = await this.prisma.user.findFirst({ where: exact, select: pluginUserSelect });

    const users = exactUser
      ? [exactUser]
      : await this.prisma.user.findMany({ ...match, select: pluginUserSelect });
    return users.map(toPluginUser);
  }

  async getProject(projectId: unknown): Promise<PluginProject | null> {
    return this.prisma.project.findUnique({
      where: { id: parseId(projectId) },
      select: { id: true, name: true, slug: true, description: true },
    });
  }

  async listProjectMembers(projectId: unknown, page?: unknown): Promise<PluginMemberPage> {
    const id = parseId(projectId);
    const { cursor, limit } = parsePage(page);
    const [project, memberships] = await Promise.all([
      this.prisma.project.findUnique({ where: { id }, select: { id: true } }),
      this.memberships(id, cursor, limit),
    ]);
    if (!project) {
      throw new AppException(ErrorCode.PROJECT_NOT_FOUND);
    }

    const result = buildCursorPage(memberships, limit, (row) => row.id);
    return { ...result, data: result.data.map(toPluginMember) };
  }

  async getRoom(roomId: unknown): Promise<PluginRoom | null> {
    const room = await this.loadReachableRoom(parseId(roomId));
    return room ? toPluginRoom(room) : null;
  }

  async listRoomParticipants(roomId: unknown, page?: unknown): Promise<PluginUserPage> {
    const id = parseId(roomId);
    const { cursor, limit } = parsePage(page);
    const room = await this.loadReachableRoom(id);
    if (!room) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND);
    }

    // A workspace room's participant rows track read state only; its audience is the project.
    const rows = room.workspace
      ? await this.memberships(room.workspace.projectId, cursor, limit)
      : await this.prisma.roomParticipant.findMany({
          where: { roomId: id, leftAt: null },
          select: { id: true, user: { select: pluginUserSelect } },
          orderBy: [...joinOrder],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        });
    const result = buildCursorPage(rows, limit, (row) => row.id);
    return { ...result, data: result.data.map((row) => toPluginUser(row.user)) };
  }

  private memberships(projectId: string, cursor: string | undefined, limit: number) {
    return this.prisma.membership.findMany({
      where: { projectId },
      select: { id: true, role: true, user: { select: pluginUserSelect } },
      orderBy: [...joinOrder],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  }

  /** Null for a missing room, a `PRIVATE` room or a hidden plugin room, so callers cannot tell them apart. */
  private async loadReachableRoom(id: string) {
    const room = await this.prisma.room.findUnique({
      where: { id },
      select: {
        id: true,
        kind: true,
        name: true,
        archivedAt: true,
        pluginId: true,
        pluginRoomType: true,
        workspace: { select: { projectId: true } },
      },
    });
    if (!room || room.kind === "PRIVATE") {
      return null;
    }
    const visible = await isPluginRoomVisible(this.prisma, room);
    return visible ? room : null;
  }
}

function parse<T extends z.ZodType>(schema: T, value: unknown, detail: string): z.output<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, { detail });
  }
  return parsed.data;
}

function parseId(value: unknown): string {
  return parse(pluginLookupIdSchema, value, "Pass a non-empty id.");
}

function parsePage(value: unknown) {
  return parse(
    createCursorQuerySchema({ defaultLimit: 50 }),
    value ?? {},
    "Pass a page as { cursor?, limit? } with a non-empty cursor and an integer limit from 1 to 100.",
  );
}
