import {
  type CreateWorkspaceInput,
  type CreateWorkspaceRoomInput,
  ErrorCode,
  type ReorderWorkspaceRoomsInput,
  type ReorderWorkspacesInput,
  type UpdateWorkspaceInput,
  type UpdateWorkspaceRoomInput,
  type Workspace,
  type WorkspaceRoom,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { allocateSlug, isUniqueViolation, slugifyName } from "../common/slug";
import { type Prisma } from "../generated/prisma/client";
import { MessageFilesService } from "../messages/message-files.service";
import { PluginRoomTypeRegistry } from "../plugins/plugin-room-type-registry";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";
import {
  enabledPluginIds,
  isListedRoom,
  isPluginRoomVisible,
  isWorkspaceRoom,
  WORKSPACE_ROOM_KINDS,
} from "../rooms/room-access";
import { createWorkspaceRoomParticipants } from "../rooms/room-unread";

import { toWorkspace, toWorkspaceRoom } from "./workspaces.mapper";

const MAX_SLUG_ATTEMPTS = 20;

const workspaceWithProject = {
  project: { select: { slug: true } },
} satisfies Prisma.WorkspaceInclude;

type WorkspaceDb = Prisma.TransactionClient | PrismaService;

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
    private readonly messageFiles: MessageFilesService,
    private readonly roomTypes: PluginRoomTypeRegistry,
  ) {}

  async create(
    userId: string,
    projectSlug: string,
    input: CreateWorkspaceInput,
  ): Promise<Workspace> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimWorkspaceSlug(tx, project.id, input.name, reserved);
          const position = await this.nextWorkspacePosition(tx, project.id);
          return tx.workspace.create({
            data: { projectId: project.id, name: input.name, slug, position },
            include: workspaceWithProject,
          });
        });
        return toWorkspace(row);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: "Could not allocate a workspace slug.",
    });
  }

  async update(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    input: UpdateWorkspaceInput,
  ): Promise<Workspace> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimWorkspaceSlug(
            tx,
            project.id,
            input.name,
            reserved,
            workspace.slug,
          );
          return tx.workspace.update({
            where: { id: workspace.id },
            data: { name: input.name, slug },
            include: workspaceWithProject,
          });
        });
        await this.emitDirectoryChangedForProject(project.id);
        return toWorkspace(row);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: "Could not allocate a workspace slug.",
    });
  }

  async remove(userId: string, projectSlug: string, workspaceSlug: string): Promise<void> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const stored = await this.messageFiles.listStoredForWorkspace(workspace.id);
    await this.prisma.workspace.delete({ where: { id: workspace.id } });
    await this.messageFiles.purgeStored(stored);
  }

  async reorder(userId: string, projectSlug: string, input: ReorderWorkspacesInput): Promise<void> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const siblings = await this.prisma.workspace.findMany({
      where: { projectId: project.id },
      select: { id: true },
      orderBy: { position: "asc" },
    });
    this.assertExactIdPermutation(
      siblings.map((row) => row.id),
      input.workspaceIds,
    );

    await this.prisma.$transaction(async (tx) => {
      for (const [position, id] of input.workspaceIds.entries()) {
        await tx.workspace.update({ where: { id }, data: { position } });
      }
    });
    await this.emitDirectoryChangedForProject(project.id);
  }

  async createRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    input: CreateWorkspaceRoomInput,
  ): Promise<WorkspaceRoom> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    if (input.kind === "PLUGIN" && !this.roomTypes.has(input.pluginId, input.pluginRoomType)) {
      throw new AppException(ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE, {
        detail: "No running plugin offers this room type.",
      });
    }
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimRoomSlug(tx, workspace.id, input.name, reserved);
          const position = await this.nextRoomPosition(tx, workspace.id);
          const created = await tx.room.create({
            data: {
              workspaceId: workspace.id,
              name: input.name,
              slug,
              kind: input.kind,
              ...(input.kind === "PLUGIN" && {
                pluginId: input.pluginId,
                pluginRoomType: input.pluginRoomType,
              }),
              position,
              archivedAt: null,
            },
          });
          await createWorkspaceRoomParticipants(tx, created.id, project.id, 0);
          return created;
        });
        if (!isWorkspaceRoom(row)) {
          throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
        }
        await this.emitDirectoryChangedForProject(project.id, row.id);
        return toWorkspaceRoom(row);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
  }

  async updateRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
    input: UpdateWorkspaceRoomInput,
  ): Promise<WorkspaceRoom> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const room = await this.requireWorkspaceRoom(workspace.id, roomSlug);
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimRoomSlug(tx, workspace.id, input.name, reserved, room.slug);
          return tx.room.update({
            where: { id: room.id },
            data: { name: input.name, slug },
          });
        });
        if (!isWorkspaceRoom(row)) {
          throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
        }
        await this.emitDirectoryChangedForProject(project.id, row.id);
        return toWorkspaceRoom(row);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
  }

  async reorderRooms(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    input: ReorderWorkspaceRoomsInput,
  ): Promise<void> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const siblings = await this.prisma.room.findMany({
      where: {
        workspaceId: workspace.id,
        kind: { in: WORKSPACE_ROOM_KINDS },
        archivedAt: null,
      },
      select: { id: true, kind: true, pluginId: true },
      orderBy: { position: "asc" },
    });
    const enabledPlugins = await enabledPluginIds(this.prisma);
    const visibleIds: string[] = [];
    const hiddenIds: string[] = [];
    for (const room of siblings) {
      (isListedRoom(room, enabledPlugins) ? visibleIds : hiddenIds).push(room.id);
    }
    this.assertExactIdPermutation(visibleIds, input.roomIds);

    await this.prisma.$transaction(async (tx) => {
      for (const [position, id] of [...input.roomIds, ...hiddenIds].entries()) {
        await tx.room.update({ where: { id }, data: { position } });
      }
    });
    await this.emitDirectoryChangedForProject(project.id);
  }

  async archiveRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
  ): Promise<WorkspaceRoom> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const room = await this.requireVisibleWorkspaceRoom(workspace.id, roomSlug);
    if (room.archivedAt) {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, { detail: "Room is already archived." });
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.room.update({
        where: { id: room.id },
        data: { archivedAt: new Date(), position: null },
      });
      await this.renumberActiveRooms(tx, workspace.id);
      return updated;
    });
    if (!isWorkspaceRoom(row)) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    await this.emitDirectoryChangedForProject(project.id, row.id);
    return toWorkspaceRoom(row);
  }

  async restoreRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
  ): Promise<WorkspaceRoom> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const room = await this.requireVisibleWorkspaceRoom(workspace.id, roomSlug);
    if (!room.archivedAt) {
      throw new AppException(ErrorCode.ROOM_NOT_ARCHIVED, { detail: "Room is not archived." });
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const position = await this.nextRoomPosition(tx, workspace.id);
      return tx.room.update({
        where: { id: room.id },
        data: { archivedAt: null, position },
      });
    });
    if (!isWorkspaceRoom(row)) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    await this.emitDirectoryChangedForProject(project.id, row.id);
    return toWorkspaceRoom(row);
  }

  async removeRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
  ): Promise<void> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const room = await this.requireWorkspaceRoom(workspace.id, roomSlug);
    const stored = await this.messageFiles.listStoredForRoom(room.id);
    await this.prisma.room.delete({ where: { id: room.id } });
    await this.messageFiles.purgeStored(stored);
    await this.emitDirectoryChangedForProject(project.id, room.id);
  }

  private async requireProject(
    userId: string,
    slug: string,
    options: { requireAdmin?: boolean } = {},
  ) {
    const project = await this.prisma.project.findUnique({
      where: { slug },
      include: { memberships: { where: { userId }, select: { role: true } } },
    });
    const role = project?.memberships[0]?.role;
    if (!project || !role) {
      throw new AppException(ErrorCode.PROJECT_NOT_FOUND, { detail: "Project not found." });
    }
    if (options.requireAdmin && role !== "ADMIN") {
      throw new AppException(ErrorCode.PROJECT_INSUFFICIENT_ROLE, {
        detail: "Project admin role is required.",
      });
    }
    return project;
  }

  private async requireWorkspace(projectId: string, slug: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { projectId_slug: { projectId, slug } },
    });
    if (!workspace) {
      throw new AppException(ErrorCode.WORKSPACE_NOT_FOUND, { detail: "Workspace not found." });
    }
    return workspace;
  }

  private async requireWorkspaceRoom(workspaceId: string, slug: string) {
    const room = await this.prisma.room.findFirst({
      where: { workspaceId, slug, kind: { in: WORKSPACE_ROOM_KINDS } },
    });
    if (!room || !isWorkspaceRoom(room)) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    return room;
  }

  private async requireVisibleWorkspaceRoom(workspaceId: string, slug: string) {
    const room = await this.requireWorkspaceRoom(workspaceId, slug);
    const visible = await isPluginRoomVisible(this.prisma, room);
    if (!visible) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    return room;
  }

  private async nextWorkspacePosition(tx: WorkspaceDb, projectId: string): Promise<number> {
    const aggregate = await tx.workspace.aggregate({
      where: { projectId },
      _max: { position: true },
    });
    return (aggregate._max.position ?? -1) + 1;
  }

  private async nextRoomPosition(tx: WorkspaceDb, workspaceId: string): Promise<number> {
    const aggregate = await tx.room.aggregate({
      where: {
        workspaceId,
        kind: { in: WORKSPACE_ROOM_KINDS },
        archivedAt: null,
      },
      _max: { position: true },
    });
    return (aggregate._max.position ?? -1) + 1;
  }

  private async renumberActiveRooms(tx: WorkspaceDb, workspaceId: string): Promise<void> {
    const rooms = await tx.room.findMany({
      where: {
        workspaceId,
        kind: { in: WORKSPACE_ROOM_KINDS },
        archivedAt: null,
      },
      select: { id: true },
      orderBy: { position: "asc" },
    });
    for (const [position, room] of rooms.entries()) {
      await tx.room.update({ where: { id: room.id }, data: { position } });
    }
  }

  private assertExactIdPermutation(expected: string[], received: string[]): void {
    if (expected.length !== received.length) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Order must include every sibling exactly once.",
      });
    }
    const expectedSet = new Set(expected);
    for (const id of received) {
      if (!expectedSet.has(id)) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Order must include every sibling exactly once.",
        });
      }
    }
  }

  private async emitDirectoryChangedForProject(projectId: string, roomId?: string): Promise<void> {
    const members = await this.prisma.membership.findMany({
      where: { projectId },
      select: { userId: true },
    });
    this.realtime.emitDirectoryChanged(
      members.map((member) => member.userId),
      roomId,
    );
  }

  private async claimWorkspaceSlug(
    tx: WorkspaceDb,
    projectId: string,
    name: string,
    reserved: Set<string>,
    ignoreSlug?: string,
  ): Promise<string> {
    const base = slugifyName(name, "workspace");
    const rows = await tx.workspace.findMany({
      where: { projectId, OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
      select: { slug: true },
    });
    const existing = rows.map((row) => row.slug).filter((slug) => slug !== ignoreSlug);
    const slug = allocateSlug(base, [...reserved, ...existing]);
    reserved.add(slug);
    return slug;
  }

  private async claimRoomSlug(
    tx: WorkspaceDb,
    workspaceId: string,
    name: string,
    reserved: Set<string>,
    ignoreSlug?: string,
  ): Promise<string> {
    const base = slugifyName(name, "room");
    const rows = await tx.room.findMany({
      where: { workspaceId, OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
      select: { slug: true },
    });
    const existing = rows.map((row) => row.slug).filter((slug) => slug !== ignoreSlug);
    const slug = allocateSlug(base, [...reserved, ...existing]);
    reserved.add(slug);
    return slug;
  }
}
