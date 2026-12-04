import { ErrorCode, notificationListQuerySchema, type NotifyInput } from "@abinest/contracts";
import { Logger } from "@nestjs/common";

import { type AppConfigService } from "../../src/config/app-config.service";
import { type MailService } from "../../src/mail/mail.service";
import { ChannelRegistry } from "../../src/notification/channels/channel.registry";
import { EmailChannel } from "../../src/notification/channels/email.channel";
import { InAppChannel } from "../../src/notification/channels/in-app.channel";
import { SmsChannel } from "../../src/notification/channels/sms.channel";
import { DeliveryRunner } from "../../src/notification/delivery-runner";
import { NotificationDispatcher } from "../../src/notification/notification.dispatcher";
import { NotificationService } from "../../src/notification/notification.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/generated/prisma/client", () => ({
  NotificationChannel: { IN_APP: "IN_APP", EMAIL: "EMAIL", SMS: "SMS" },
}));

const input: NotifyInput = {
  userId: "user-1",
  type: "message.mentioned",
  title: "Alice mentioned you",
  body: "Alice mentioned you in a message.",
};

interface DeliveryRow {
  id: string;
  channel: "IN_APP" | "EMAIL" | "SMS";
  status: "PENDING" | "SENT" | "FAILED";
  error: string | null;
}

/** Just enough of Prisma, in memory, for the real service, runner and channels. */
function createStore() {
  const notifications: Record<string, unknown>[] = [];
  const deliveries: DeliveryRow[] = [];
  const prisma = {
    notification: {
      create: jest.fn(
        async (args: {
          data: Record<string, unknown> & {
            deliveries: { create: { channel: DeliveryRow["channel"] }[] };
          };
        }) => {
          const { deliveries: nested, ...fields } = args.data;
          const row = {
            id: `n-${notifications.length + 1}`,
            readAt: null,
            createdAt: new Date("2026-11-26T00:00:00.000Z"),
            data: null,
            ...fields,
          };
          notifications.push(row);
          const created = nested.create.map<DeliveryRow>((item) => {
            const delivery: DeliveryRow = {
              id: `d-${deliveries.length + 1}`,
              channel: item.channel,
              status: "PENDING",
              error: null,
            };
            deliveries.push(delivery);
            return delivery;
          });
          return { ...row, deliveries: created };
        },
      ),
      findUnique: jest.fn(
        async (args: { where: { id: string } }) =>
          notifications.find((row) => row.id === args.where.id) ?? null,
      ),
      findMany: jest.fn(async () => notifications),
    },
    notificationDelivery: {
      findUnique: jest.fn(
        async (args: { where: { id: string } }) =>
          deliveries.find((row) => row.id === args.where.id) ?? null,
      ),
      update: jest.fn(async (args: { where: { id: string }; data: Partial<DeliveryRow> }) =>
        Object.assign(deliveries.find((row) => row.id === args.where.id) ?? {}, args.data),
      ),
    },
    user: { findUnique: jest.fn(async () => ({ email: "bob@example.com" })) },
  };
  return { prisma, notifications, deliveries };
}

function setup(
  options: { mail?: boolean; email?: boolean; sms?: boolean; queue?: { add: jest.Mock } } = {},
) {
  const store = createStore();
  const groups = {
    mail: { enabled: options.mail ?? false },
    notifications: { emailEnabled: options.email ?? false },
  };
  // Test doubles: the channels read two settings groups; SMS reads one env flag.
  const settings = {
    get: (group: keyof typeof groups) => groups[group],
  } as unknown as SystemSettingsService;
  const mail = { sendTemplate: jest.fn(async (): Promise<void> => undefined) };
  const prisma = store.prisma as unknown as PrismaService;
  const registry = new ChannelRegistry(
    new InAppChannel(),
    new SmsChannel({ notificationSmsEnabled: options.sms ?? false } as unknown as AppConfigService),
    new EmailChannel(mail as unknown as MailService, prisma, settings),
  );
  const runner = new DeliveryRunner(prisma, registry);
  const dispatcher = new NotificationDispatcher(
    runner,
    options.queue as unknown as ConstructorParameters<typeof NotificationDispatcher>[1],
  );
  const service = new NotificationService(prisma, registry, dispatcher, new RealtimePublisher());
  return { service, runner, groups, mail, ...store };
}

/** Lets the un-awaited in-process delivery finish; every double resolves on the microtask queue. */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function summary(rows: DeliveryRow[]) {
  return rows.map(({ channel, status }) => `${channel}:${status}`);
}

describe("notification delivery", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("without Redis or mail", () => {
    it("stores the notification, delivers it in-app and lists it", async () => {
      const { service, deliveries, mail } = setup();

      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT"]);
      expect(mail.sendTemplate).not.toHaveBeenCalled();
      const page = await service.listForUser("user-1", notificationListQuerySchema.parse({}));
      expect(page.data).toHaveLength(1);
    });
  });

  describe("email", () => {
    it("is added when mail and notification email are on", async () => {
      const { service, deliveries, mail } = setup({ mail: true, email: true });

      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "EMAIL:SENT"]);
      expect(mail.sendTemplate).toHaveBeenCalledWith(
        expect.objectContaining({ to: "bob@example.com" }),
      );
    });

    it.each([
      ["notification email is off", { mail: true, email: false }],
      ["mail is off", { mail: false, email: true }],
    ])("is left out when %s", async (_label, options) => {
      const { service, deliveries, mail } = setup(options);

      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT"]);
      expect(mail.sendTemplate).not.toHaveBeenCalled();
    });

    it("follows a settings change on the next notification", async () => {
      const { service, deliveries, groups } = setup();
      await service.notify(input);
      await settle();

      groups.mail.enabled = true;
      groups.notifications.emailEnabled = true;
      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "IN_APP:SENT", "EMAIL:SENT"]);
    });

    it("fails a waiting email without sending when mail is switched off first", async () => {
      const queue = { add: jest.fn(async () => undefined) };
      const { service, runner, deliveries, groups, mail } = setup({
        mail: true,
        email: true,
        queue,
      });
      await service.notify(input);

      groups.mail.enabled = false;
      await runner.run({ notificationId: "n-1", deliveryId: "d-2", channel: "email" });

      expect(deliveries[1]).toMatchObject({ status: "FAILED", error: "Channel disabled" });
      expect(mail.sendTemplate).not.toHaveBeenCalled();
    });
  });

  describe("with a queue", () => {
    it("adds one job per delivery with 3 attempts and exponential backoff", async () => {
      const queue = { add: jest.fn(async () => undefined) };
      const { service, deliveries } = setup({ mail: true, email: true, queue });

      await service.notify(input);
      await settle();

      const options = expect.objectContaining({
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
      });
      expect(queue.add.mock.calls).toEqual([
        [
          "deliver:in_app",
          { notificationId: "n-1", deliveryId: "d-1", channel: "in_app" },
          options,
        ],
        ["deliver:email", { notificationId: "n-1", deliveryId: "d-2", channel: "email" }, options],
      ]);
      // The worker runs them, not this process.
      expect(summary(deliveries)).toEqual(["IN_APP:PENDING", "EMAIL:PENDING"]);
    });

    it("ends SENT when a retry succeeds after a failed attempt", async () => {
      const queue = { add: jest.fn(async () => undefined) };
      const { service, runner, deliveries, mail } = setup({ mail: true, email: true, queue });
      await service.notify(input);
      const job = { notificationId: "n-1", deliveryId: "d-2", channel: "email" as const };
      mail.sendTemplate.mockRejectedValueOnce(new Error("temporary"));

      await expect(runner.run(job)).rejects.toThrow("temporary");
      expect(deliveries[1]?.status).toBe("FAILED");
      await runner.run(job);

      expect(deliveries[1]).toMatchObject({ status: "SENT", error: null });
    });

    it("raises NOTIFICATION_QUEUE_FAILED and keeps the rows when the queue rejects", async () => {
      const queue = {
        add: jest.fn(async () => {
          throw new Error("redis down");
        }),
      };
      const { service, notifications, deliveries } = setup({ queue });

      await expect(service.notify(input)).rejects.toMatchObject({
        code: ErrorCode.NOTIFICATION_QUEUE_FAILED,
      });
      expect(notifications).toHaveLength(1);
      expect(deliveries).toHaveLength(1);
    });
  });

  describe("in process", () => {
    it("returns before a slow email finishes", async () => {
      const { service, deliveries, mail } = setup({ mail: true, email: true });
      mail.sendTemplate.mockReturnValue(new Promise(() => undefined));

      await expect(service.notify(input)).resolves.toMatchObject({ userId: "user-1" });
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "EMAIL:PENDING"]);
    });

    it("records a failed email once, without retrying or failing the caller", async () => {
      const { service, deliveries, mail } = setup({ mail: true, email: true });
      mail.sendTemplate.mockRejectedValue(new Error("SMTP unreachable"));

      await expect(service.notify(input)).resolves.toMatchObject({ userId: "user-1" });
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "EMAIL:FAILED"]);
      expect(deliveries[1]?.error).toBe("SMTP unreachable");
      expect(mail.sendTemplate).toHaveBeenCalledTimes(1);
    });
  });

  describe("sms", () => {
    it("is added when the SMS flag is on", async () => {
      const { service, deliveries } = setup({ mail: true, email: true, sms: true });

      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "SMS:SENT", "EMAIL:SENT"]);
    });

    it("is left out when the SMS flag is off", async () => {
      const { service, deliveries } = setup({ mail: true, email: true });

      await service.notify(input);
      await settle();

      expect(summary(deliveries)).toEqual(["IN_APP:SENT", "EMAIL:SENT"]);
    });
  });
});
