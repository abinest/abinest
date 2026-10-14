import { ErrorCode, type NotificationListQuery } from "@app/contracts";

import { AppException } from "../common/errors/app.exception";
import { type AppConfigService } from "../config/app-config.service";
import { type PrismaService } from "../prisma/prisma.service";

import { NotificationService } from "./notification.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../generated/prisma/client", () => ({
  NotificationChannel: {
    IN_APP: "IN_APP",
    EMAIL: "EMAIL",
    SMS: "SMS",
  },
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const existingReadAt = new Date("2026-01-01T00:00:00.000Z");

function notificationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "n-1",
    userId: "user-1",
    type: "project.member_joined",
    title: "ada@example.com joined İş Takibi",
    body: "ada@example.com joined the project İş Takibi.",
    data: null,
    readAt: null,
    createdAt,
    ...overrides,
  };
}

function listQuery(unread?: boolean): NotificationListQuery {
  return {
    limit: 10,
    sort: [],
    ...(unread === undefined ? {} : { filter: { unread } }),
  };
}

describe("NotificationService", () => {
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const update = jest.fn();
  const prisma = {
    notification: { findMany, findFirst, update },
  };
  const queue = { add: jest.fn() };
  const config = { notificationEnabled: true };
  const service = new NotificationService(
    prisma as unknown as PrismaService,
    config as unknown as AppConfigService,
    queue as unknown as ConstructorParameters<typeof NotificationService>[2],
  );

  beforeEach(() => {
    jest.clearAllMocks();
    findMany.mockResolvedValue([]);
  });

  it("lists unread rows for the caller, newest first", async () => {
    await service.listForUser("user-1", listQuery(true));

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", readAt: null },
        orderBy: [{ createdAt: "desc" }],
        take: 11,
      }),
    );
  });

  it("lists read rows when unread is false", async () => {
    await service.listForUser("user-1", listQuery(false));

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", readAt: { not: null } },
        orderBy: [{ createdAt: "desc" }],
      }),
    );
  });

  it("lists read and unread rows when the filter is omitted", async () => {
    await service.listForUser("user-1", listQuery());

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
        orderBy: [{ createdAt: "desc" }],
      }),
    );
  });

  it("sets readAt when the notification is unread", async () => {
    findFirst.mockResolvedValue(notificationRow());
    const written: { at: Date | null } = { at: null };
    update.mockImplementation((args: { where: { id: string }; data: { readAt: Date } }) => {
      expect(args.where).toEqual({ id: "n-1" });
      written.at = args.data.readAt;
      return notificationRow({ readAt: args.data.readAt });
    });

    const result = await service.markRead("user-1", "n-1");

    expect(update).toHaveBeenCalledTimes(1);
    if (!(written.at instanceof Date)) {
      throw new Error("expected readAt to be written");
    }
    expect(result.readAt).toBe(written.at.toISOString());
  });

  it("keeps the original readAt when the notification is already read", async () => {
    findFirst.mockResolvedValue(notificationRow({ readAt: existingReadAt }));

    const result = await service.markRead("user-1", "n-1");

    expect(update).not.toHaveBeenCalled();
    expect(result.readAt).toBe(existingReadAt.toISOString());
  });

  it("rejects a notification the caller does not own", async () => {
    findFirst.mockResolvedValue(null);

    await expect(service.markRead("user-1", "n-other")).rejects.toBeInstanceOf(AppException);
    await expect(service.markRead("user-1", "n-other")).rejects.toMatchObject({
      code: ErrorCode.NOTIFICATION_NOT_FOUND,
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "n-other", userId: "user-1" },
    });
    expect(update).not.toHaveBeenCalled();
  });
});

describe("NotificationService when disabled", () => {
  const findMany = jest.fn();
  const create = jest.fn();
  const updateMany = jest.fn();
  const prisma = {
    notification: { findMany, create, updateMany },
  };
  const queue = { add: jest.fn() };
  const service = new NotificationService(
    prisma as unknown as PrismaService,
    { notificationEnabled: false } as unknown as AppConfigService,
    queue as unknown as ConstructorParameters<typeof NotificationService>[2],
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns an empty page and does not read storage", async () => {
    const page = await service.listForUser("user-1", listQuery(true));

    expect(page).toEqual({ data: [], nextCursor: null, hasMore: false });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("skips notify", async () => {
    const result = await service.notify({
      userId: "user-1",
      type: "project.member_joined",
      title: "ada@example.com joined İş Takibi",
      body: "ada@example.com joined the project İş Takibi.",
      channels: ["in_app"],
    });

    expect(result).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("does not mark rows read", async () => {
    await expect(service.markRead("user-1", "n-1")).rejects.toMatchObject({
      code: ErrorCode.NOTIFICATION_NOT_FOUND,
    });
    await expect(service.markAllRead("user-1")).resolves.toEqual({ updated: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });
});
