import { randomBytes } from "node:crypto";

import {
  type AuthUser,
  type CreateJoinTokenInput,
  type CreateProjectInput,
  ErrorCode,
  isJoinTokenDurationAllowed,
  type JoinToken,
  type JoinTokenDuration,
  type JoinTokenList,
  type JoinTokenPreview,
  type Project,
  type ProjectListPage,
  type ProjectListQuery,
  type ProjectMember,
  type ProjectMemberList,
  type ProjectSortField,
  type SortDirection,
  type UpdateMembershipRoleInput,
  type UpdateProjectInput,
  buildCursorPage,
} from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { createWorkspaceParticipantsForMember } from "../rooms/room-unread";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { effectiveExpiresAt, expiresAtFor, joinTokenStatus } from "./join-token";
import { ProjectNotifier } from "./project-notifier";
import { type ProjectRow, toJoinToken, toProject, toProjectMember } from "./projects.mapper";
import { slugifyProjectName } from "./slug";

/** Bounds unique-index retries when two creates pick the same slug. */
const MAX_SLUG_ATTEMPTS = 20;

/** Panel route segment. A project must not take this slug. */
const RESERVED_SLUGS = new Set(["new"]);

const memberSelect = {
  userId: true,
  role: true,
  user: { select: { email: true, name: true } },
} satisfies Prisma.MembershipSelect;

type ProjectDb = Prisma.TransactionClient | PrismaService;

function membershipInclude(userId: string): Prisma.ProjectInclude {
  return {
    memberships: { where: { userId }, select: { role: true } },
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectNotifier: ProjectNotifier,
    private readonly settings: SystemSettingsService,
  ) {}

  async create(
    { userId, role }: Pick<AuthUser, "userId" | "role">,
    input: CreateProjectInput,
  ): Promise<Project> {
    if (this.settings.get("access").projectCreation === "admins" && role !== "ADMIN") {
      throw new AppException(ErrorCode.PROJECT_CREATION_RESTRICTED, {
        detail: "Only admins can create projects.",
      });
    }
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const slug = await this.claimSlug(tx, input.name, reserved);
          return tx.project.create({
            data: {
              name: input.name,
              slug,
              description: input.description ?? null,
              memberships: { create: { userId, role: "ADMIN" } },
            },
            include: membershipInclude(userId),
          });
        });
        return toProject(row);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: "Could not allocate a project slug.",
    });
  }

  async list(userId: string, query: ProjectListQuery): Promise<ProjectListPage> {
    const primary =
      query.sort.length > 0
        ? query.sort
        : [{ field: "createdAt" as const, direction: "desc" as const }];
    const tieDirection = primary.at(-1)?.direction ?? "desc";
    const orderBy: Prisma.ProjectOrderByWithRelationInput[] = [
      ...primary.map((item) => toOrderBy(item.field, item.direction)),
      { id: tieDirection },
    ];

    const rows = await this.prisma.project.findMany({
      where: { memberships: { some: { userId } } },
      orderBy,
      include: membershipInclude(userId),
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    return {
      data: page.data.map((row) => toProject(row)),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async get(userId: string, slug: string): Promise<Project> {
    const row = await this.findForCaller(userId, slug);
    return toProject(row);
  }

  async update(userId: string, slug: string, input: UpdateProjectInput): Promise<Project> {
    const row = await this.findForCaller(userId, slug, { requireAdmin: true });
    const description = input.description !== undefined ? { description: input.description } : {};

    if (input.name === undefined) {
      const updated = await this.prisma.project.update({
        where: { id: row.id },
        data: description,
        include: membershipInclude(userId),
      });
      return toProject(updated);
    }

    const name = input.name;
    const reserved = new Set<string>();

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        const updated = await this.prisma.$transaction(async (tx) => {
          const nextSlug = await this.claimSlug(tx, name, reserved, row.slug);
          return tx.project.update({
            where: { id: row.id },
            data: { name, slug: nextSlug, ...description },
            include: membershipInclude(userId),
          });
        });
        return toProject(updated);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: "Could not allocate a project slug.",
    });
  }

  async remove(userId: string, slug: string): Promise<void> {
    const row = await this.findForCaller(userId, slug, { requireAdmin: true });
    await this.prisma.project.delete({ where: { id: row.id } });
  }

  async listMembers(userId: string, slug: string): Promise<ProjectMemberList> {
    const project = await this.findForCaller(userId, slug, { requireAdmin: true });
    const rows = await this.prisma.membership.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
      select: {
        userId: true,
        role: true,
        user: { select: { email: true, name: true } },
      },
    });
    return { data: rows.map((row) => toProjectMember(row)) };
  }

  async updateMemberRole(
    callerId: string,
    slug: string,
    memberUserId: string,
    input: UpdateMembershipRoleInput,
  ): Promise<ProjectMember> {
    const project = await this.findForCaller(callerId, slug, { requireAdmin: true });
    // Lock admin rows before a demotion so two concurrent updates cannot both
    // observe a remaining admin and leave the project with zero admins.
    return this.prisma.$transaction(async (tx) => {
      if (input.role === "MEMBER") {
        await tx.$queryRaw`
          SELECT id FROM "memberships"
          WHERE "projectId" = ${project.id} AND role = 'ADMIN'::"MembershipRole"
          FOR UPDATE
        `;
      }

      const existing = await tx.membership.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: memberUserId } },
        select: memberSelect,
      });
      if (!existing) {
        throw new AppException(ErrorCode.MEMBERSHIP_NOT_FOUND, {
          detail: "Membership not found.",
        });
      }
      if (existing.role === input.role) {
        return toProjectMember(existing);
      }

      if (existing.role === "ADMIN" && input.role === "MEMBER") {
        const otherAdmins = await tx.membership.count({
          where: { projectId: project.id, role: "ADMIN", NOT: { userId: memberUserId } },
        });
        if (otherAdmins === 0) {
          throw new AppException(ErrorCode.PROJECT_LAST_ADMIN, {
            detail: "At least one project admin must remain.",
          });
        }
      }

      const updated = await tx.membership.update({
        where: { projectId_userId: { projectId: project.id, userId: memberUserId } },
        data: { role: input.role },
        select: memberSelect,
      });
      return toProjectMember(updated);
    });
  }

  async removeMember(callerId: string, slug: string, memberUserId: string): Promise<void> {
    const project = await this.findForCaller(callerId, slug, { requireAdmin: true });
    // Lock the target row so a concurrent promotion cannot change a member
    // into an admin between the role check and the delete.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "memberships"
        WHERE "projectId" = ${project.id} AND "userId" = ${memberUserId}
        FOR UPDATE
      `;

      const existing = await tx.membership.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: memberUserId } },
        select: { role: true },
      });
      if (!existing) {
        throw new AppException(ErrorCode.MEMBERSHIP_NOT_FOUND, {
          detail: "Membership not found.",
        });
      }
      if (existing.role === "ADMIN") {
        throw new AppException(ErrorCode.PROJECT_ADMIN_NOT_REMOVABLE, {
          detail: "A project admin cannot be removed.",
        });
      }

      await tx.membership.delete({
        where: { projectId_userId: { projectId: project.id, userId: memberUserId } },
      });
    });
  }

  async createJoinToken(
    userId: string,
    slug: string,
    input: CreateJoinTokenInput,
  ): Promise<JoinToken> {
    const project = await this.findForCaller(userId, slug, { requireAdmin: true });
    const max = this.maxJoinLinkDuration();
    if (!isJoinTokenDurationAllowed(input.duration, max)) {
      throw new AppException(ErrorCode.JOIN_LINK_DURATION_NOT_ALLOWED, {
        detail: "Join links cannot last that long.",
      });
    }
    const now = new Date();
    const row = await this.prisma.joinToken.create({
      data: {
        createdAt: now,
        projectId: project.id,
        token: randomBytes(32).toString("base64url"),
        expiresAt: expiresAtFor(input.duration, now),
        createdById: userId,
      },
    });
    return presentJoinToken(row, now, max);
  }

  async listJoinTokens(userId: string, slug: string): Promise<JoinTokenList> {
    const project = await this.findForCaller(userId, slug, { requireAdmin: true });
    const now = new Date();
    const rows = await this.prisma.joinToken.findMany({
      where: { projectId: project.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const max = this.maxJoinLinkDuration();
    return { data: rows.map((row) => presentJoinToken(row, now, max)) };
  }

  async revokeJoinToken(userId: string, slug: string, tokenId: string): Promise<JoinToken> {
    const project = await this.findForCaller(userId, slug, { requireAdmin: true });
    const now = new Date();
    const row = await this.prisma.joinToken.findFirst({
      where: { id: tokenId, projectId: project.id },
    });
    if (!row) {
      throw new AppException(ErrorCode.JOIN_TOKEN_NOT_FOUND, { detail: "Join token not found." });
    }
    const max = this.maxJoinLinkDuration();
    if (joinTokenStatus(row, now, max) !== "active") {
      throw new AppException(ErrorCode.JOIN_TOKEN_INACTIVE, {
        detail: "Join token is not active.",
      });
    }
    const updated = await this.prisma.joinToken.update({
      where: { id: row.id },
      data: { revokedAt: now },
    });
    return presentJoinToken(updated, now, max);
  }

  async previewJoinToken(token: string): Promise<JoinTokenPreview> {
    const row = await this.findActiveToken(token);
    return { projectName: row.project.name };
  }

  async acceptJoinToken(userId: string, token: string): Promise<Project> {
    const now = new Date();
    const max = this.maxJoinLinkDuration();
    const accepted = await this.prisma.$transaction(async (tx) => {
      const row = await tx.joinToken.findUnique({
        where: { token },
        include: { project: true },
      });
      if (!row) {
        throw new AppException(ErrorCode.JOIN_TOKEN_NOT_FOUND, { detail: "Join token not found." });
      }
      if (joinTokenStatus(row, now, max) !== "active") {
        throw new AppException(ErrorCode.JOIN_TOKEN_INACTIVE, {
          detail: "Join token is not active.",
        });
      }

      const existing = await tx.membership.findUnique({
        where: { projectId_userId: { projectId: row.projectId, userId } },
      });
      if (existing) {
        return { project: row.project, role: existing.role, created: false };
      }

      try {
        await tx.membership.create({
          data: { projectId: row.projectId, userId, role: "MEMBER" },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        const raced = await tx.membership.findUnique({
          where: { projectId_userId: { projectId: row.projectId, userId } },
        });
        if (!raced) {
          throw error;
        }
        return { project: row.project, role: raced.role, created: false };
      }

      await createWorkspaceParticipantsForMember(tx, userId, row.projectId);
      return { project: row.project, role: "MEMBER" as const, created: true };
    });

    if (accepted.created) {
      await this.notifyAdmins(accepted.project, userId);
    }

    return toProject({
      ...accepted.project,
      memberships: [{ role: accepted.role }],
    });
  }

  private async notifyAdmins(
    project: { id: string; slug: string; name: string },
    joinedUserId: string,
  ): Promise<void> {
    const [admins, joined] = await Promise.all([
      this.prisma.membership.findMany({
        where: { projectId: project.id, role: "ADMIN" },
        select: { userId: true },
      }),
      this.prisma.user.findUnique({
        where: { id: joinedUserId },
        select: { email: true },
      }),
    ]);

    if (!joined) {
      return;
    }

    try {
      await this.projectNotifier.memberJoined({
        projectId: project.id,
        projectSlug: project.slug,
        projectName: project.name,
        joinedUserId,
        joinedUserEmail: joined.email,
        adminUserIds: admins.map((admin) => admin.userId),
      });
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.NOTIFICATION_QUEUE_FAILED) {
        this.logger.error(`Join notification queue failed for project ${project.id}`);
        return;
      }
      throw error;
    }
  }

  private maxJoinLinkDuration(): JoinTokenDuration {
    return this.settings.get("access").maxJoinLinkDuration;
  }

  private async findActiveToken(token: string) {
    const now = new Date();
    const row = await this.prisma.joinToken.findUnique({
      where: { token },
      include: { project: { select: { name: true } } },
    });
    if (!row) {
      throw new AppException(ErrorCode.JOIN_TOKEN_NOT_FOUND, { detail: "Join token not found." });
    }
    if (joinTokenStatus(row, now, this.maxJoinLinkDuration()) !== "active") {
      throw new AppException(ErrorCode.JOIN_TOKEN_INACTIVE, {
        detail: "Join token is not active.",
      });
    }
    return row;
  }

  private async findForCaller(
    userId: string,
    slug: string,
    options: { requireAdmin?: boolean } = {},
  ): Promise<ProjectRow> {
    const row = await this.prisma.project.findUnique({
      where: { slug },
      include: membershipInclude(userId),
    });
    const role = row?.memberships[0]?.role;

    if (!row || !role) {
      throw new AppException(ErrorCode.PROJECT_NOT_FOUND, { detail: "Project not found." });
    }

    if (options.requireAdmin && role !== "ADMIN") {
      throw new AppException(ErrorCode.PROJECT_INSUFFICIENT_ROLE, {
        detail: "Project admin role is required.",
      });
    }

    return row;
  }

  private async claimSlug(
    tx: ProjectDb,
    name: string,
    reserved: Set<string>,
    ignoreSlug?: string,
  ): Promise<string> {
    const base = slugifyProjectName(name);
    const rows = await tx.project.findMany({
      where: { OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
      select: { slug: true },
    });
    const pattern = new RegExp(`^${escapeRegExp(base)}(?:-(\\d+))?$`);
    const taken = new Set<string>(reserved);
    if (RESERVED_SLUGS.has(base)) {
      taken.add(base);
    }
    for (const row of rows) {
      if (row.slug === ignoreSlug) {
        continue;
      }
      if (pattern.test(row.slug)) {
        taken.add(row.slug);
      }
    }

    if (!taken.has(base)) {
      reserved.add(base);
      return base;
    }

    let suffix = 2;
    while (taken.has(`${base}-${suffix}`)) {
      suffix += 1;
    }
    const slug = `${base}-${suffix}`;
    reserved.add(slug);
    return slug;
  }
}

function presentJoinToken(
  row: Parameters<typeof toJoinToken>[0] & { revokedAt: Date | null },
  now: Date,
  max: JoinTokenDuration,
): JoinToken {
  return toJoinToken(row, effectiveExpiresAt(row, max), joinTokenStatus(row, now, max));
}

function toOrderBy(
  field: ProjectSortField,
  direction: SortDirection,
): Prisma.ProjectOrderByWithRelationInput {
  if (field === "name") {
    return { name: direction };
  }
  return { createdAt: direction };
}
