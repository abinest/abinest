import {
  type AdminUser,
  type AdminUserListPage,
  type AdminUserListQuery,
  type AdminUserSortField,
  buildCursorPage,
  ErrorCode,
  type SortDirection,
  type UpdateAdminUserInput,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

import { toAdminUser, userPublicSelect } from "./users.mapper";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AdminUserListQuery): Promise<AdminUserListPage> {
    const where: Prisma.UserWhereInput = { role: { not: "BOT" } };
    const role = query.filter?.role;
    if (role === "ADMIN" || role === "USER") {
      where.role = role;
    }
    if (query.filter?.email) {
      where.email = { contains: query.filter.email, mode: "insensitive" };
    }

    const primary =
      query.sort.length > 0
        ? query.sort
        : [{ field: "createdAt" as const, direction: "desc" as const }];
    const tieDirection = primary.at(-1)?.direction ?? "desc";
    const orderBy: Prisma.UserOrderByWithRelationInput[] = [
      ...primary.map((item) => toOrderBy(item.field, item.direction)),
      { id: tieDirection },
    ];

    const rows = await this.prisma.user.findMany({
      where,
      orderBy,
      select: userPublicSelect,
      take: query.limit + 1,
      ...(query.cursor
        ? {
            cursor: { id: query.cursor },
            skip: 1,
          }
        : {}),
    });

    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    return {
      data: page.data.map(toAdminUser),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async get(id: string): Promise<AdminUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userPublicSelect,
    });

    if (!user || user.role === "BOT") {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    return toAdminUser(user);
  }

  async verifyEmail(id: string): Promise<AdminUser> {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!existing || existing.role === "BOT") {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { emailVerified: true },
      select: userPublicSelect,
    });

    return toAdminUser(updated);
  }

  async update(id: string, input: UpdateAdminUserInput): Promise<AdminUser> {
    if (input.role === "USER") {
      return this.demote(id, input);
    }

    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!existing || existing.role === "BOT") {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: patchData(input),
      select: userPublicSelect,
    });
    return toAdminUser(updated);
  }

  /**
   * Demotion locks every admin row first so two concurrent updates cannot both
   * observe a remaining admin and leave the table with zero admins.
   */
  private async demote(id: string, input: UpdateAdminUserInput): Promise<AdminUser> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "users" WHERE role = 'ADMIN'::"UserRole" FOR UPDATE`;

      const existing = await tx.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!existing || existing.role === "BOT") {
        throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User not found." });
      }

      if (existing.role === "ADMIN") {
        const otherAdmins = await tx.user.count({
          where: { role: "ADMIN", NOT: { id } },
        });
        if (otherAdmins === 0) {
          throw new AppException(ErrorCode.USER_LAST_ADMIN, {
            detail: "At least one admin must remain.",
          });
        }
      }

      const updated = await tx.user.update({
        where: { id },
        data: patchData(input),
        select: userPublicSelect,
      });
      return toAdminUser(updated);
    });
  }
}

function toOrderBy(
  field: AdminUserSortField,
  direction: SortDirection,
): Prisma.UserOrderByWithRelationInput {
  if (field === "email") {
    return { email: direction };
  }
  return { createdAt: direction };
}

function patchData(input: UpdateAdminUserInput): Prisma.UserUpdateInput {
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
  };
}
