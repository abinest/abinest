import {
  entrySearchQuerySchema,
  ErrorCode,
  saveWeekSchema,
  weekQuerySchema,
} from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { weekDayDate } from "../../src/timesheet/timesheet.mapper";
import { TimesheetService } from "../../src/timesheet/timesheet.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const week = "2026-10-11";
const monday = "2026-10-12";
const tuesday = "2026-10-13";
const wednesday = "2026-10-14";

function access(role: "ADMIN" | "MEMBER" | null) {
  if (role === null) {
    return { id: "project-1", memberships: [] };
  }

  return {
    id: "project-1",
    memberships: [{ id: "membership-1", role }],
  };
}

const project = { slug: "is-takibi", name: "İş Takibi" };

function memberships() {
  return [{ id: "membership-1", projectId: "project-1", project }];
}

function sheet(overrides: Record<string, unknown> = {}) {
  return {
    seconds: 7200,
    date: weekDayDate(week, "tuesday"),
    entry: { id: "entry-1", title: "API auth", description: null },
    project,
    ...overrides,
  };
}

describe("week grid schemas", () => {
  it("resolves any calendar day to its week and rejects a date-time or a foreign user id", () => {
    expect(weekQuerySchema.safeParse({ week: "2026-10-13" }).data).toEqual({ week });
    expect(weekQuerySchema.safeParse({ week: "2026-10-12T00:00:00.000Z" }).success).toBe(false);
    expect(saveWeekSchema.safeParse({ rows: [], userId: "user-2" }).success).toBe(false);
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", userId: "user-2", [monday]: 3600 }],
      }).success,
    ).toBe(false);
    expect(entrySearchQuerySchema.safeParse({ q: "ab" }).success).toBe(false);
    expect(entrySearchQuerySchema.safeParse({}).data).toEqual({ q: undefined });
    expect(entrySearchQuerySchema.safeParse({ q: "api" }).data).toEqual({ q: "api" });
  });

  it("trims titles, rejects duplicates and invalid durations, and keeps distinct letter case", () => {
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "  API auth  ", [monday]: 7200 }],
      }).data?.rows[0],
    ).toEqual({ project: "is-takibi", title: "API auth", [monday]: 7200 });
    expect(
      saveWeekSchema.safeParse({
        rows: [
          { project: "is-takibi", title: "API auth", [monday]: 900 },
          { project: "is-takibi", title: "API auth", [tuesday]: 900 },
        ],
      }).success,
    ).toBe(false);
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", [monday]: 600 }],
      }).success,
    ).toBe(false);
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", [monday]: 87_300 }],
      }).success,
    ).toBe(false);
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", monday: 3600 }],
      }).success,
    ).toBe(false);
    expect(
      saveWeekSchema.safeParse({
        rows: [
          { project: "is-takibi", title: "API", [monday]: 900 },
          { project: "is-takibi", title: "Api", [tuesday]: 900 },
        ],
      }).success,
    ).toBe(true);
    expect(
      saveWeekSchema.safeParse({
        rows: [
          { project: "is-takibi", title: "API auth", description: "  login  ", [monday]: 900 },
        ],
      }).data?.rows[0]?.description,
    ).toBe("login");
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", description: "" }],
      }).data?.rows[0]?.description,
    ).toBe(null);
    expect(
      saveWeekSchema.safeParse({
        rows: [{ project: "is-takibi", title: "API auth", description: "x".repeat(501) }],
      }).success,
    ).toBe(false);
  });
});

describe("TimesheetService", () => {
  const prisma = {
    project: { findUnique: jest.fn() },
    membership: { findMany: jest.fn() },
    timesheet: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      create: jest.fn(),
    },
    timesheetEntry: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  };

  const service = new TimesheetService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.timesheet.deleteMany.mockResolvedValue({ count: 0 });
    prisma.timesheet.create.mockResolvedValue({ id: "sheet-1" });
    prisma.timesheetEntry.upsert.mockImplementation(
      (args: { create: { title: string; description: string | null } }) =>
        Promise.resolve({
          id: "entry-1",
          title: args.create.title,
          description: args.create.description,
        }),
    );
    prisma.timesheetEntry.findMany.mockResolvedValue([]);
    prisma.project.findUnique.mockResolvedValue(access("MEMBER"));
    prisma.membership.findMany.mockResolvedValue(memberships());
    prisma.timesheet.findMany.mockResolvedValue([]);
  });

  it("returns an empty week for a member and does not query other people", async () => {
    prisma.timesheet.findMany.mockImplementation(
      (args: { where: { userId?: { not?: string } } }) => {
        if (args.where.userId?.not) {
          throw new Error("others queried");
        }
        return Promise.resolve([]);
      },
    );

    const grid = await service.get("user-1", week);

    expect(grid).toEqual({ week, rows: [] });
    expect(prisma.timesheet.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.timesheetEntry.findMany).not.toHaveBeenCalled();
  });

  it("returns the caller's Tuesday seconds and omits empty days", async () => {
    prisma.timesheet.findMany.mockResolvedValue([sheet()]);

    const grid = await service.get("user-1", week);

    expect(grid.rows).toEqual([
      {
        id: "entry-1",
        title: "API auth",
        description: null,
        project,
        [tuesday]: 7200,
      },
    ]);
  });

  it("returns rows from every project the caller belongs to", async () => {
    const first = { slug: "alpha", name: "Alpha" };
    const other = { slug: "panel", name: "Panel" };
    prisma.membership.findMany.mockResolvedValue([
      { id: "membership-1", projectId: "project-1", project: first },
      { id: "membership-2", projectId: "project-2", project: other },
    ]);
    prisma.timesheet.findMany.mockResolvedValue([
      sheet({ project: first }),
      sheet({
        seconds: 3600,
        date: weekDayDate(week, "monday"),
        entry: { id: "entry-2", title: "Panel", description: null },
        project: other,
      }),
    ]);

    const grid = await service.get("user-1", week);

    expect(grid.rows.map((row) => row.project.slug)).toEqual(["alpha", "panel"]);
    expect(prisma.timesheet.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "user-1",
          projectId: { in: ["project-1", "project-2"] },
        }) as unknown,
      }),
    );
  });

  it("returns an empty week when the caller has no memberships", async () => {
    prisma.membership.findMany.mockResolvedValue([]);

    const grid = await service.get("user-1", week);

    expect(grid).toEqual({ week, rows: [] });
  });

  it("rejects a save for a project the caller has not joined", async () => {
    await expect(
      service.save("user-1", week, {
        rows: [{ project: "missing", title: "API auth", [monday]: 3600 }],
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });

    expect(prisma.timesheet.deleteMany).not.toHaveBeenCalled();
    expect(prisma.timesheetEntry.upsert).not.toHaveBeenCalled();
  });

  it("resolves a mid-week date to the Sunday that starts that week", async () => {
    const grid = await service.get("user-1", "2026-10-13");

    expect(grid.week).toBe(week);
    expect(prisma.timesheet.findMany).toHaveBeenCalled();
  });

  it("rejects a date-time week before reading", async () => {
    await expect(service.get("user-1", "2026-10-13T00:00:00.000Z")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });

    try {
      await service.get("user-1", "2026-10-13T00:00:00.000Z");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).getStatus()).toBe(422);
    }

    expect(prisma.membership.findMany).not.toHaveBeenCalled();
  });

  it("replaces the caller's week and returns the saved grid", async () => {
    prisma.timesheet.findMany.mockResolvedValue([
      sheet({
        seconds: 10_800,
        date: weekDayDate(week, "wednesday"),
      }),
    ]);

    const grid = await service.save("user-1", week, {
      rows: [{ project: "is-takibi", title: "  API auth  ", [wednesday]: 10_800 }],
    });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.timesheet.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        projectId: { in: ["project-1"] },
        date: {
          gte: weekDayDate(week, "sunday"),
          lte: weekDayDate(week, "saturday"),
        },
      },
    });
    expect(prisma.timesheetEntry.upsert).toHaveBeenCalledWith({
      where: { projectId_title: { projectId: "project-1", title: "API auth" } },
      create: { projectId: "project-1", title: "API auth", description: null },
      update: { title: "API auth" },
    });
    expect(prisma.timesheet.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        timesheetEntryId: "entry-1",
        projectId: "project-1",
        date: weekDayDate(week, "wednesday"),
        seconds: 10_800,
      },
    });
    expect(grid.rows).toEqual([
      {
        id: "entry-1",
        title: "API auth",
        description: null,
        project,
        [wednesday]: 10_800,
      },
    ]);
  });

  it("deletes omitted day rows by replacing the caller's week", async () => {
    await service.save("user-1", week, {
      rows: [{ project: "is-takibi", title: "API auth", [monday]: 3600 }],
    });

    expect(prisma.timesheet.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.timesheet.create).toHaveBeenCalledTimes(1);
  });

  it("clears the week when the row list is empty and keeps shared entries", async () => {
    const grid = await service.save("user-1", week, { rows: [] });

    expect(prisma.timesheet.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.timesheet.create).not.toHaveBeenCalled();
    expect(prisma.timesheetEntry.upsert).not.toHaveBeenCalled();
    expect(grid.rows).toEqual([]);
  });

  it("scopes the replace to the caller", async () => {
    await service.save("user-1", week, {
      rows: [{ project: "is-takibi", title: "API auth", [monday]: 3600 }],
    });

    expect(prisma.timesheet.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ userId: "user-1" }) as unknown,
    });
    expect(prisma.timesheet.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "user-1" }) as unknown,
    });
  });

  it("reuses one entry per title and stores distinct letter case separately", async () => {
    await service.save("user-1", week, {
      rows: [
        { project: "is-takibi", title: "API", description: "login", [monday]: 900 },
        { project: "is-takibi", title: "Api", [tuesday]: 900 },
      ],
    });

    expect(prisma.timesheetEntry.upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { projectId_title: { projectId: "project-1", title: "API" } },
        create: expect.objectContaining({ title: "API", description: "login" }) as unknown,
        update: { description: "login" },
      }),
    );
    expect(prisma.timesheetEntry.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { projectId_title: { projectId: "project-1", title: "Api" } },
        update: { title: "Api" },
      }),
    );
  });

  it("creates the shared entry when a title has no durations", async () => {
    await service.save("user-1", week, {
      rows: [{ project: "is-takibi", title: "API auth", description: null }],
    });

    expect(prisma.timesheetEntry.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.timesheet.create).not.toHaveBeenCalled();
  });

  it("does not write when the body is rejected", async () => {
    const rejected = [
      {
        rows: [
          { project: "is-takibi", title: "API auth", [monday]: 3600 },
          { project: "is-takibi", title: "API auth", [tuesday]: 3600 },
        ],
      },
      { rows: [{ project: "is-takibi", title: "API auth", [monday]: 600 }] },
      { rows: [{ project: "is-takibi", title: "API auth", [monday]: 87_300 }] },
      { rows: [{ project: "is-takibi", title: "API auth", [monday]: 3600 }], userId: "user-2" },
      { rows: [{ project: "is-takibi", title: "API auth", "2026-10-18": 3600 }] },
    ];

    for (const body of rejected) {
      await expect(service.save("user-1", week, body)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
    }

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.timesheet.deleteMany).not.toHaveBeenCalled();
    expect(prisma.timesheet.create).not.toHaveBeenCalled();
    expect(prisma.timesheetEntry.upsert).not.toHaveBeenCalled();
  });

  it("returns the first entries when the search is empty", async () => {
    prisma.timesheetEntry.findMany.mockResolvedValue([
      { id: "entry-1", title: "API auth", description: null },
    ]);

    await expect(service.searchEntries("user-1", "is-takibi", {})).resolves.toEqual([
      { id: "entry-1", title: "API auth", description: null },
    ]);
    expect(prisma.timesheetEntry.findMany).toHaveBeenCalledWith({
      where: { projectId: "project-1" },
      orderBy: { title: "asc" },
      take: 20,
      select: { id: true, title: true, description: true },
    });
  });

  it("filters entries when the search has at least 3 characters", async () => {
    await service.searchEntries("user-1", "is-takibi", { q: "api" });

    expect(prisma.timesheetEntry.findMany).toHaveBeenCalledWith({
      where: { projectId: "project-1", title: { contains: "api", mode: "insensitive" } },
      orderBy: { title: "asc" },
      take: 20,
      select: { id: true, title: true, description: true },
    });
  });

  it("rejects a search shorter than 3 characters before reading entries", async () => {
    await expect(service.searchEntries("user-1", "is-takibi", { q: "ab" })).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(prisma.timesheetEntry.findMany).not.toHaveBeenCalled();
  });
});
