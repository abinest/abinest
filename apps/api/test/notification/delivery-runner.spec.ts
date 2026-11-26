import { type NotificationJob } from "@abinest/contracts";
import { Logger } from "@nestjs/common";

import { type ChannelRegistry } from "../../src/notification/channels/channel.registry";
import { DeliveryRunner } from "../../src/notification/delivery-runner";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const job: NotificationJob = { notificationId: "n-1", deliveryId: "d-1", channel: "email" };

const notification = {
  id: "n-1",
  userId: "user-1",
  type: "message.mentioned",
  title: "Alice mentioned you",
  body: "Alice mentioned you in a message.",
  data: { roomId: "r-1" },
};

interface Options {
  notificationRow?: unknown;
  deliveryRow?: unknown;
  /** `null` simulates a channel with no adapter. */
  adapter?: null | { enabled?: boolean; sendError?: unknown };
}

function setup(options: Options = {}) {
  const update = jest.fn(async () => ({}));
  const prisma = {
    notification: {
      findUnique: jest.fn(async () =>
        options.notificationRow === undefined ? notification : options.notificationRow,
      ),
    },
    notificationDelivery: {
      findUnique: jest.fn(async () =>
        options.deliveryRow === undefined ? { id: "d-1", status: "PENDING" } : options.deliveryRow,
      ),
      update,
    },
  };
  const send = jest.fn(async () => {
    if (options.adapter?.sendError !== undefined) {
      throw options.adapter.sendError;
    }
  });
  const registry = {
    get: jest.fn(() =>
      options.adapter === null
        ? undefined
        : { isEnabled: () => options.adapter?.enabled ?? true, send },
    ),
  };
  // Test doubles: only the Prisma and registry members the runner calls.
  const runner = new DeliveryRunner(
    prisma as unknown as PrismaService,
    registry as unknown as ChannelRegistry,
  );
  return { runner, update, send };
}

function lastUpdate(update: jest.Mock): { data: Record<string, unknown> } {
  const calls = update.mock.calls as unknown as [{ data: Record<string, unknown> }][];
  return calls[calls.length - 1][0];
}

describe("DeliveryRunner", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sends and marks the delivery SENT", async () => {
    const { runner, update, send } = setup();

    await runner.run(job);

    expect(send).toHaveBeenCalledWith({
      notificationId: "n-1",
      deliveryId: "d-1",
      userId: "user-1",
      type: "message.mentioned",
      title: notification.title,
      body: notification.body,
      data: { roomId: "r-1" },
    });
    expect(lastUpdate(update).data).toMatchObject({ status: "SENT", error: null });
  });

  it("marks FAILED with the error and rethrows when the adapter fails", async () => {
    const { runner, update } = setup({ adapter: { sendError: new Error("x".repeat(600)) } });

    await expect(runner.run(job)).rejects.toThrow();

    const { data } = lastUpdate(update);
    expect(data.status).toBe("FAILED");
    expect(data.error).toHaveLength(500);
  });

  it("fails a disabled channel without sending or throwing", async () => {
    const { runner, update, send } = setup({ adapter: { enabled: false } });

    await expect(runner.run(job)).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(lastUpdate(update).data).toEqual({ status: "FAILED", error: "Channel disabled" });
  });

  it("fails an unknown channel without throwing", async () => {
    const { runner, update } = setup({ adapter: null });

    await expect(runner.run(job)).resolves.toBeUndefined();

    expect(lastUpdate(update).data).toEqual({
      status: "FAILED",
      error: "Unknown notification channel",
    });
  });

  it("does nothing when the delivery is already SENT", async () => {
    const { runner, update, send } = setup({ deliveryRow: { id: "d-1", status: "SENT" } });

    await runner.run(job);

    expect(send).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it.each<[string, Options]>([
    ["notification", { notificationRow: null }],
    ["delivery", { deliveryRow: null }],
  ])("drops the job when the %s row is missing", async (_label, options) => {
    const { runner, update, send } = setup(options);

    await expect(runner.run(job)).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
