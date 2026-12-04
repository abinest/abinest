import {
  ErrorCode,
  MESSAGE_MENTIONED_NOTIFICATION_TYPE,
  type NotificationListQuery,
  notificationListQuerySchema,
} from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type ChannelRegistry } from "../../src/notification/channels/channel.registry";
import { type NotificationDispatcher } from "../../src/notification/notification.dispatcher";
import { NotificationService } from "../../src/notification/notification.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/generated/prisma/client", () => ({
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

function listQuery(
  unread?: boolean,
  typeFilter?: { type?: string; excludeType?: string },
): NotificationListQuery {
  if (unread === undefined && typeFilter === undefined) {
    return { limit: 10, sort: [] };
  }
  const filter: NonNullable<NotificationListQuery["filter"]> = {
    unread,
    type: typeFilter?.type,
    excludeType: typeFilter?.excludeType,
  };
  return { limit: 10, sort: [], filter };
}

describe("NotificationService", () => {
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const update = jest.fn();
  const updateMany = jest.fn();
  const emitToUser = jest.fn();
  const prisma = {
    notification: { findMany, findFirst, update, updateMany },
  };
  // The inbox methods touch neither the registry nor the dispatcher.
  const service = new NotificationService(
    prisma as unknown as PrismaService,
    {} as unknown as ChannelRegistry,
    {} as unknown as NotificationDispatcher,
    { emitToUser } as unknown as RealtimePublisher,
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

  it("lists one notification type", async () => {
    await service.listForUser(
      "user-1",
      listQuery(undefined, { type: MESSAGE_MENTIONED_NOTIFICATION_TYPE }),
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", type: MESSAGE_MENTIONED_NOTIFICATION_TYPE },
      }),
    );
  });

  it("excludes one notification type", async () => {
    await service.listForUser(
      "user-1",
      listQuery(undefined, { excludeType: MESSAGE_MENTIONED_NOTIFICATION_TYPE }),
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", type: { not: MESSAGE_MENTIONED_NOTIFICATION_TYPE } },
      }),
    );
  });

  it("applies unread and type together", async () => {
    await service.listForUser(
      "user-1",
      listQuery(true, { type: MESSAGE_MENTIONED_NOTIFICATION_TYPE }),
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "user-1",
          readAt: null,
          type: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
        },
      }),
    );
  });

  it("rejects both type filters and an empty type", () => {
    const both = notificationListQuerySchema.safeParse({
      filter: {
        type: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
        excludeType: "project.member_joined",
      },
    });
    const empty = notificationListQuerySchema.safeParse({
      filter: { type: "" },
    });

    expect(both.success).toBe(false);
    expect(empty.success).toBe(false);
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
    expect(emitToUser.mock.calls).toEqual([
      ["user-1", { type: "notification.read", notificationType: "project.member_joined" }],
    ]);
  });

  it("keeps the original readAt when the notification is already read", async () => {
    findFirst.mockResolvedValue(notificationRow({ readAt: existingReadAt }));

    const result = await service.markRead("user-1", "n-1");

    expect(update).not.toHaveBeenCalled();
    expect(emitToUser).not.toHaveBeenCalled();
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
    expect(emitToUser).not.toHaveBeenCalled();
  });

  it("signals once without a type when marking all changes rows", async () => {
    updateMany.mockResolvedValue({ count: 3 });

    await expect(service.markAllRead("user-1")).resolves.toEqual({ updated: 3 });

    expect(emitToUser.mock.calls).toEqual([["user-1", { type: "notification.read" }]]);
  });

  it("stays silent when marking all changes nothing", async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(service.markAllRead("user-1")).resolves.toEqual({ updated: 0 });

    expect(emitToUser).not.toHaveBeenCalled();
  });
});

describe("NotificationService.notify realtime signal", () => {
  const create = jest.fn();
  const dispatch = jest.fn();
  const emitToUser = jest.fn();
  const service = new NotificationService(
    { notification: { create } } as unknown as PrismaService,
    { enabledChannels: () => [] } as unknown as ChannelRegistry,
    { dispatch } as unknown as NotificationDispatcher,
    { emitToUser } as unknown as RealtimePublisher,
  );
  const input = {
    userId: "user-1",
    type: "call.missed",
    title: "Missed call from Ada",
    body: "You missed a call from Ada.",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockResolvedValue({ ...notificationRow(input), deliveries: [] });
    dispatch.mockResolvedValue(undefined);
  });

  it("sends the recipient only the stored type", async () => {
    await service.notify(input);

    expect(emitToUser.mock.calls).toEqual([
      ["user-1", { type: "notification.created", notificationType: "call.missed" }],
    ]);
  });

  it("signals before the deliveries are dispatched", async () => {
    await service.notify(input);

    expect(emitToUser.mock.invocationCallOrder[0]).toBeLessThan(
      dispatch.mock.invocationCallOrder[0],
    );
  });

  it("still signals when queueing the deliveries fails", async () => {
    dispatch.mockRejectedValue(new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED));

    await expect(service.notify(input)).rejects.toMatchObject({
      code: ErrorCode.NOTIFICATION_QUEUE_FAILED,
    });
    expect(emitToUser).toHaveBeenCalledTimes(1);
  });
});
