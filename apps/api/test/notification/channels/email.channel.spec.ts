import { ErrorCode, NotificationChannel } from "@abinest/contracts";

import { type MailService } from "../../../src/mail/mail.service";
import { EmailChannel } from "../../../src/notification/channels/email.channel";
import { type PrismaService } from "../../../src/prisma/prisma.service";
import { type SystemSettingsService } from "../../../src/system-settings/system-settings.service";

function setup(options: { emailEnabled: boolean; mailEnabled: boolean; userEmail?: string }) {
  const groups = {
    notifications: { emailEnabled: options.emailEnabled },
    mail: { enabled: options.mailEnabled },
  };
  const mail = { sendTemplate: jest.fn(async () => undefined) };
  const prisma = {
    user: {
      findUnique: jest.fn(async () =>
        options.userEmail === undefined ? null : { email: options.userEmail },
      ),
    },
  };
  // Test doubles: isEnabled reads two settings groups, send reads one user and calls the mailer.
  const settings = {
    get: (group: keyof typeof groups) => groups[group],
  } as unknown as SystemSettingsService;
  const channel = new EmailChannel(
    mail as unknown as MailService,
    prisma as unknown as PrismaService,
    settings,
  );
  return { channel, groups, mail };
}

describe("EmailChannel.isEnabled", () => {
  it("delivers when notification email and mail are both on", () => {
    expect(setup({ emailEnabled: true, mailEnabled: true }).channel.isEnabled()).toBe(true);
  });

  it.each([
    ["notification email is off", { emailEnabled: false, mailEnabled: true }],
    ["mail is off", { emailEnabled: true, mailEnabled: false }],
    ["both are off", { emailEnabled: false, mailEnabled: false }],
  ])("skips delivery when %s", (_label, options) => {
    expect(setup(options).channel.isEnabled()).toBe(false);
  });

  it("stops delivering when mail is switched off later", () => {
    const { channel, groups } = setup({ emailEnabled: true, mailEnabled: true });
    expect(channel.isEnabled()).toBe(true);

    groups.mail.enabled = false;

    expect(channel.isEnabled()).toBe(false);
  });

  it("starts delivering once mail and notification email are enabled, without a restart", () => {
    const { channel, groups } = setup({ emailEnabled: false, mailEnabled: false });
    expect(channel.isEnabled()).toBe(false);

    groups.mail.enabled = true;
    groups.notifications.emailEnabled = true;

    expect(channel.isEnabled()).toBe(true);
  });
});

describe("EmailChannel.send", () => {
  const context = {
    notificationId: "n1",
    deliveryId: "d1",
    userId: "u1",
    type: "message.mentioned",
    title: "Alice mentioned you",
    body: "Alice mentioned you in a message.",
    data: null,
  };

  it("is the email channel", () => {
    expect(setup({ emailEnabled: true, mailEnabled: true }).channel.channel).toBe(
      NotificationChannel.email,
    );
  });

  it("sends the notification template to the recipient's address", async () => {
    const { channel, mail } = setup({
      emailEnabled: true,
      mailEnabled: true,
      userEmail: "bob@example.com",
    });

    await channel.send(context);

    expect(mail.sendTemplate).toHaveBeenCalledWith({
      to: "bob@example.com",
      template: "notification",
      vars: { title: context.title, body: context.body },
    });
  });

  it("fails with USER_NOT_FOUND when the recipient is gone", async () => {
    const { channel, mail } = setup({ emailEnabled: true, mailEnabled: true });

    await expect(channel.send(context)).rejects.toMatchObject({ code: ErrorCode.USER_NOT_FOUND });
    expect(mail.sendTemplate).not.toHaveBeenCalled();
  });
});
