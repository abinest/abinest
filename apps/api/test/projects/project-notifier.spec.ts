import { ErrorCode, NotificationChannel } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type NotificationService } from "../../src/notification/notification.service";
import { ProjectNotifier } from "../../src/projects/project-notifier";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

describe("ProjectNotifier", () => {
  const notifications = { notify: jest.fn() };
  const notifier = new ProjectNotifier(notifications as unknown as NotificationService);

  beforeEach(() => {
    jest.clearAllMocks();
    notifications.notify.mockResolvedValue({});
  });

  it("writes an in-app record for each admin except the joiner", async () => {
    await notifier.memberJoined({
      projectId: "project-1",
      projectSlug: "is-takibi",
      projectName: "İş Takibi",
      joinedUserId: "user-2",
      joinedUserEmail: "ada@example.com",
      adminUserIds: ["admin-1", "user-2"],
    });

    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: "admin-1",
      type: "project.member_joined",
      title: "ada@example.com joined İş Takibi",
      body: "ada@example.com joined the project İş Takibi.",
      data: {
        projectSlug: "is-takibi",
        joinedUserId: "user-2",
        projectName: "İş Takibi",
        joinedUserEmail: "ada@example.com",
      },
      channels: [NotificationChannel.in_app],
    });
  });

  it("continues when the queue rejects one delivery", async () => {
    notifications.notify
      .mockRejectedValueOnce(new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED))
      .mockResolvedValueOnce({});

    await expect(
      notifier.memberJoined({
        projectId: "project-1",
        projectSlug: "is-takibi",
        projectName: "İş Takibi",
        joinedUserId: "user-2",
        joinedUserEmail: "ada@example.com",
        adminUserIds: ["admin-1", "admin-2"],
      }),
    ).resolves.toBeUndefined();

    expect(notifications.notify).toHaveBeenCalledTimes(2);
  });
});
