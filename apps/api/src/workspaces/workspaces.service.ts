import {
  type CreateWorkspaceInput,
  type CreateWorkspaceRoomInput,
  ErrorCode,
  type UpdateWorkspaceInput,
  type UpdateWorkspaceRoomInput,
  type Workspace,
  type WorkspaceRoom,
} from "@app/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { allocateSlug, isUniqueViolation, slugifyName } from "../common/slug";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";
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
          return tx.workspace.create({
            data: { projectId: project.id, name: input.name, slug },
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
    await this.prisma.workspace.delete({ where: { id: workspace.id } });
  }

  async createRoom(
    userId: string,
    projectSlug: string,
    workspaceSlug: string,
    input: CreateWorkspaceRoomInput,
  ): Promise<WorkspaceRoom> {
    const project = await this.requireProject(userId, projectSlug, { requireAdmin: true });
    const workspace = await this.requireWorkspace(project.id, workspaceSlug);
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimRoomSlug(tx, workspace.id, input.name, reserved);
          const created = await tx.room.create({
            data: {
              workspaceId: workspace.id,
              name: input.name,
              slug,
              kind: input.kind,
            },
          });
          await createWorkspaceRoomParticipants(tx, created.id, project.id, 0);
          return created;
        });
        if (row.kind !== "ANNOUNCEMENT" && row.kind !== "CHAT") {
          throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
        }
        const members = await this.prisma.membership.findMany({
          where: { projectId: project.id },
          select: { userId: true },
        });
        this.realtime.emitDirectoryChanged(
          members.map((member) => member.userId),
          row.id,
        );
        return toWorkspaceRoom({ ...row, kind: row.kind });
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
        if (row.kind !== "ANNOUNCEMENT" && row.kind !== "CHAT") {
          throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
        }
        return toWorkspaceRoom({ ...row, kind: row.kind });
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Could not allocate a room slug." });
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
    const members = await this.prisma.membership.findMany({
      where: { projectId: project.id },
      select: { userId: true },
    });
    await this.prisma.room.delete({ where: { id: room.id } });
    this.realtime.emitDirectoryChanged(
      members.map((member) => member.userId),
      room.id,
    );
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
      where: { workspaceId, slug, kind: { in: ["ANNOUNCEMENT", "CHAT"] } },
    });
    if (!room || (room.kind !== "ANNOUNCEMENT" && room.kind !== "CHAT")) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    return room;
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
