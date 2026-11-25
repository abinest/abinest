import {
  calendarNoon,
  ENTRY_LIST_LIMIT,
  entrySearchQuerySchema,
  ErrorCode,
  type SaveWeekInput,
  saveWeekSchema,
  type TimesheetEntry,
  type WeekGrid,
  weekDates,
  weekQuerySchema,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

import { toTimeRows, weekDayDate } from "./timesheet.mapper";

type Db = Prisma.TransactionClient | PrismaService;

interface MembershipHit {
  projectId: string;
  membershipId: string;
  role: "ADMIN" | "MEMBER";
}

interface MembershipRow {
  id: string;
  projectId: string;
  project: { slug: string; name: string };
}

const entrySelect = { id: true, title: true, description: true } as const;

@Injectable()
export class TimesheetService {
  constructor(private readonly prisma: PrismaService) {}

  async searchEntries(userId: string, slug: string, query: unknown): Promise<TimesheetEntry[]> {
    const parsed = entrySearchQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED);
    }

    const access = await this.requireMembership(this.prisma, slug, userId);
    return this.prisma.timesheetEntry.findMany({
      where: {
        projectId: access.projectId,
        ...(parsed.data.q
          ? { title: { contains: parsed.data.q, mode: "insensitive" as const } }
          : {}),
      },
      orderBy: { title: "asc" },
      take: ENTRY_LIST_LIMIT,
      select: entrySelect,
    });
  }

  async get(userId: string, week: string): Promise<WeekGrid> {
    const weekStart = this.parseWeek(week);
    return this.readGrid(this.prisma, userId, weekStart);
  }

  async save(userId: string, week: string, body: unknown): Promise<WeekGrid> {
    const weekStart = this.parseWeek(week);
    const input = this.parseBody(body, weekStart);

    await this.prisma.$transaction(async (tx) => {
      const memberships = await this.memberships(tx, userId);
      const bySlug = new Map(
        memberships.map((membership) => [membership.project.slug, membership]),
      );
      if (input.rows.some((row) => !bySlug.has(row.project))) {
        throw new AppException(ErrorCode.PROJECT_NOT_FOUND);
      }

      // Serialize replaces for this caller so two saves cannot both insert.
      await tx.$queryRaw`
        SELECT "id" FROM "memberships"
        WHERE "userId" = ${userId}
        FOR UPDATE
      `;

      await tx.timesheet.deleteMany({
        where: {
          userId,
          projectId: { in: memberships.map((membership) => membership.projectId) },
          date: weekBounds(weekStart),
        },
      });

      for (const row of input.rows) {
        const membership = bySlug.get(row.project);
        if (!membership) {
          throw new AppException(ErrorCode.PROJECT_NOT_FOUND);
        }
        const entry = await tx.timesheetEntry.upsert({
          where: {
            projectId_title: { projectId: membership.projectId, title: row.title },
          },
          create: {
            projectId: membership.projectId,
            title: row.title,
            description: row.description ?? null,
          },
          update:
            row.description === undefined ? { title: row.title } : { description: row.description },
        });

        for (const [key, value] of Object.entries(row)) {
          if (
            key === "title" ||
            key === "description" ||
            key === "project" ||
            typeof value !== "number"
          ) {
            continue;
          }
          await tx.timesheet.create({
            data: {
              userId,
              timesheetEntryId: entry.id,
              projectId: membership.projectId,
              date: calendarNoon(key),
              seconds: value,
            },
          });
        }
      }
    });

    return this.get(userId, weekStart);
  }

  private parseWeek(week: string): string {
    const parsed = weekQuerySchema.safeParse({ week });
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED);
    }
    return parsed.data.week;
  }

  private parseBody(body: unknown, week: string): SaveWeekInput {
    const parsed = saveWeekSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED);
    }

    const allowed = new Set(weekDates(week));
    for (const row of parsed.data.rows) {
      for (const key of Object.keys(row)) {
        if (key === "title" || key === "description" || key === "project" || allowed.has(key)) {
          continue;
        }
        throw new AppException(ErrorCode.VALIDATION_FAILED);
      }
    }

    return parsed.data;
  }

  private async requireMembership(db: Db, slug: string, userId: string): Promise<MembershipHit> {
    const project = await db.project.findUnique({
      where: { slug },
      select: {
        id: true,
        memberships: {
          where: { userId },
          select: { id: true, role: true },
          take: 1,
        },
      },
    });

    const membership = project?.memberships[0];
    if (!project || !membership) {
      throw new AppException(ErrorCode.PROJECT_NOT_FOUND);
    }

    return {
      projectId: project.id,
      membershipId: membership.id,
      role: membership.role,
    };
  }

  private async memberships(db: Db, userId: string): Promise<MembershipRow[]> {
    return db.membership.findMany({
      where: { userId },
      select: {
        id: true,
        projectId: true,
        project: { select: { slug: true, name: true } },
      },
    });
  }

  private async readGrid(db: Db, userId: string, week: string): Promise<WeekGrid> {
    const memberships = await this.memberships(db, userId);
    const mine = await db.timesheet.findMany({
      where: {
        userId,
        projectId: { in: memberships.map((membership) => membership.projectId) },
        date: weekBounds(week),
      },
      include: {
        entry: { select: entrySelect },
        project: { select: { slug: true, name: true } },
      },
    });

    return {
      week,
      rows: toTimeRows(mine),
    };
  }
}

function weekBounds(week: string): { gte: Date; lte: Date } {
  return {
    gte: weekDayDate(week, "sunday"),
    lte: weekDayDate(week, "saturday"),
  };
}
