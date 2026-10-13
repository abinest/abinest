import {
  type CreateProjectInput,
  ErrorCode,
  type Project,
  type ProjectListPage,
  type ProjectListQuery,
  type ProjectSortField,
  type SortDirection,
  type UpdateProjectInput,
  buildCursorPage,
} from "@app/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

import { type ProjectRow, toProject } from "./projects.mapper";
import { slugifyProjectName } from "./slug";

/** Bounds unique-index retries when two creates pick the same slug. */
const MAX_SLUG_ATTEMPTS = 20;

/** Panel route segment. A project must not take this slug. */
const RESERVED_SLUGS = new Set(["new"]);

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
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateProjectInput): Promise<Project> {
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

function toOrderBy(
  field: ProjectSortField,
  direction: SortDirection,
): Prisma.ProjectOrderByWithRelationInput {
  if (field === "name") {
    return { name: direction };
  }
  return { createdAt: direction };
}
