import { Logger } from "@nestjs/common";

import { CallSweeperService } from "../../src/calls/call-sweeper.service";
import { type CallsService } from "../../src/calls/calls.service";
import { type LiveKitClient } from "../../src/calls/livekit.client";
import { type AppConfigService } from "../../src/config/app-config.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
// The real service pulls in ESM-only mail dependencies that this suite does not load.
jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

describe("CallSweeperService media rooms", () => {
  const now = new Date("2026-05-01T12:00:00.000Z");
  const prisma = { call: { findMany: jest.fn() } };
  const calls = {
    onRingStarted: jest.fn(),
    timeout: jest.fn(),
    mediaRoomGone: jest.fn(),
  };
  const liveKit = { listRoomNames: jest.fn<Promise<string[]>, []>() };
  const config = { callsConfigured: true };

  let sweeper: CallSweeperService;

  function activeCalls(...ids: string[]): void {
    prisma.call.findMany.mockImplementation(({ where }: { where: { status: string } }) =>
      Promise.resolve(where.status === "ACTIVE" ? ids.map((id) => ({ id })) : []),
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now });
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    config.callsConfigured = true;
    calls.onRingStarted.mockReturnValue(() => undefined);
    calls.mediaRoomGone.mockResolvedValue(undefined);
    liveKit.listRoomNames.mockResolvedValue([]);
    activeCalls();
    sweeper = new CallSweeperService(
      calls as unknown as CallsService,
      prisma as unknown as PrismaService,
      config as AppConfigService,
      liveKit as unknown as LiveKitClient,
    );
  });

  afterEach(() => {
    sweeper.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("ends only the calls whose media room is gone", async () => {
    activeCalls("alive", "gone");
    liveKit.listRoomNames.mockResolvedValue(["call_alive", "someone-else"]);

    await sweeper.sweepMissingMediaRooms();

    expect(calls.mediaRoomGone.mock.calls).toEqual([["gone"]]);
  });

  it("looks only at calls answered at least 60 seconds ago", async () => {
    await sweeper.sweepMissingMediaRooms();

    expect(prisma.call.findMany).toHaveBeenCalledWith({
      where: { status: "ACTIVE", answeredAt: { lte: new Date(now.getTime() - 60_000) } },
      select: { id: true },
    });
    expect(liveKit.listRoomNames).not.toHaveBeenCalled();
  });

  it("ends nothing when the media server cannot be reached, then recovers", async () => {
    activeCalls("c1");
    liveKit.listRoomNames.mockRejectedValueOnce(new Error("connect ECONNREFUSED"));

    await expect(sweeper.sweepMissingMediaRooms()).resolves.toBeUndefined();
    expect(calls.mediaRoomGone).not.toHaveBeenCalled();

    await sweeper.sweepMissingMediaRooms();
    expect(calls.mediaRoomGone).toHaveBeenCalledWith("c1");
  });

  it("keeps going when ending one call fails", async () => {
    activeCalls("c1", "c2");
    calls.mediaRoomGone.mockRejectedValueOnce(new Error("db"));

    await sweeper.sweepMissingMediaRooms();

    expect(calls.mediaRoomGone.mock.calls).toEqual([["c1"], ["c2"]]);
  });

  it("does not start a second sweep while one is waiting on the media server", async () => {
    activeCalls("c1");
    let answer: (rooms: string[]) => void = () => undefined;
    liveKit.listRoomNames.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const first = sweeper.sweepMissingMediaRooms();
    await sweeper.sweepMissingMediaRooms();
    await jest.advanceTimersByTimeAsync(0);
    answer([]);
    await first;

    expect(liveKit.listRoomNames).toHaveBeenCalledTimes(1);
  });

  it("sweeps at boot and then every 60 seconds until destroyed", async () => {
    activeCalls("c1");
    liveKit.listRoomNames.mockResolvedValue(["call_c1"]);

    sweeper.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(0);
    expect(liveKit.listRoomNames).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(59_999);
    expect(liveKit.listRoomNames).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(liveKit.listRoomNames).toHaveBeenCalledTimes(2);

    sweeper.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(120_000);
    expect(liveKit.listRoomNames).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  describe("ring expiry", () => {
    function storedCalls(...stored: { id: string; status: string }[]): void {
      prisma.call.findMany.mockImplementation(({ where }: { where: { status: string } }) =>
        Promise.resolve(stored.filter((call) => call.status === where.status)),
      );
    }

    it("times out an answered group call that still rings someone", async () => {
      storedCalls({ id: "unanswered", status: "RINGING" }, { id: "answered", status: "ACTIVE" });

      await sweeper.sweepExpiredRings();

      expect(calls.timeout.mock.calls).toEqual([["unanswered"], ["answered"]]);
      expect(prisma.call.findMany).toHaveBeenLastCalledWith({
        where: {
          status: "ACTIVE",
          ringExpiresAt: { lte: now },
          room: { kind: "GROUP" },
          participants: { some: { state: "RINGING" } },
        },
        select: { id: true },
      });
    });

    it("sweeps an answered group call after a restart, with no timer for it", async () => {
      storedCalls({ id: "answered", status: "ACTIVE" });
      liveKit.listRoomNames.mockResolvedValue(["call_answered"]);

      sweeper.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(2_000);

      expect(calls.timeout.mock.calls).toEqual([["answered"]]);
    });

    it("leaves an ended call alone", async () => {
      storedCalls({ id: "over", status: "ENDED" });

      await sweeper.sweepExpiredRings();

      expect(calls.timeout).not.toHaveBeenCalled();
    });
  });

  it("never touches the media server while calls are disabled", async () => {
    config.callsConfigured = false;

    sweeper.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(120_000);

    expect(prisma.call.findMany).not.toHaveBeenCalled();
    expect(liveKit.listRoomNames).not.toHaveBeenCalled();
  });
});
