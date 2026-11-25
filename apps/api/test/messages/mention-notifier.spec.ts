import {
  ErrorCode,
  MESSAGE_MENTIONED_NOTIFICATION_TYPE,
  NotificationChannel,
  type NotifyInput,
} from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { MentionNotifier } from "../../src/messages/mention-notifier";
import { type NotificationService } from "../../src/notification/notification.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

function notifyCalls(): NotifyInput[] {
  return (notifications.notify.mock.calls as [NotifyInput][]).map((call) => call[0]);
}

const notifications = { notify: jest.fn() };

describe("MentionNotifier", () => {
  const prisma = {
    roomParticipant: { findMany: jest.fn() },
  };
  const notifier = new MentionNotifier(
    notifications as unknown as NotificationService,
    prisma as unknown as PrismaService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    notifications.notify.mockResolvedValue({});
    prisma.roomParticipant.findMany.mockResolvedValue([
      { userId: "alice" },
      { userId: "bob" },
      { userId: "carol" },
    ]);
  });

  it("notifies a direct USER mention", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [{ kind: "USER", userId: "bob" }],
    });

    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: "bob",
      type: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
      title: "alice@example.com mentioned you",
      body: "alice@example.com mentioned you in a message.",
      data: {
        messageId: "msg-1",
        roomId: "room-1",
        mentionKind: "USER",
      },
      channels: [NotificationChannel.in_app],
    });
    expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
  });

  it("expands EVERYONE to other participants", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [{ kind: "EVERYONE", userId: null }],
    });

    const calls = notifyCalls();
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.userId).sort()).toEqual(["bob", "carol"]);
    expect(calls.every((call) => call.data?.mentionKind === "EVERYONE")).toBe(true);
  });

  it("dedupes USER and EVERYONE for the same user", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [
        { kind: "USER", userId: "bob" },
        { kind: "EVERYONE", userId: null },
      ],
    });

    const calls = notifyCalls();
    const bobCalls = calls.filter((call) => call.userId === "bob");
    expect(bobCalls).toHaveLength(1);
    expect(bobCalls[0]?.data?.mentionKind).toBe("USER");
    expect(calls).toHaveLength(2);
  });

  it("skips when there are no mention rows", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [],
    });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("continues when one queue delivery fails", async () => {
    notifications.notify
      .mockRejectedValueOnce(new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED))
      .mockResolvedValueOnce({});

    await expect(
      notifier.messageMentioned({
        messageId: "msg-1",
        roomId: "room-1",
        authorId: "alice",
        authorLabel: "alice@example.com",
        mentionRows: [{ kind: "EVERYONE", userId: null }],
      }),
    ).resolves.toBeUndefined();

    expect(notifications.notify).toHaveBeenCalledTimes(2);
  });

  it("notifies only targets added since previousMentionRows", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [
        { kind: "USER", userId: "bob" },
        { kind: "USER", userId: "carol" },
      ],
      previousMentionRows: [{ kind: "USER", userId: "bob" }],
    });

    const calls = notifyCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.userId).toBe("carol");
  });

  it("notifies new everyone expansion targets on edit", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [{ kind: "EVERYONE", userId: null }],
      previousMentionRows: [{ kind: "USER", userId: "bob" }],
    });

    const calls = notifyCalls();
    expect(calls.map((call) => call.userId).sort()).toEqual(["carol"]);
    expect(calls[0]?.data?.mentionKind).toBe("EVERYONE");
  });

  it("does not notify when edit mention set is unchanged", async () => {
    await notifier.messageMentioned({
      messageId: "msg-1",
      roomId: "room-1",
      authorId: "alice",
      authorLabel: "alice@example.com",
      mentionRows: [{ kind: "USER", userId: "bob" }],
      previousMentionRows: [{ kind: "USER", userId: "bob" }],
    });

    expect(notifications.notify).not.toHaveBeenCalled();
  });
});
