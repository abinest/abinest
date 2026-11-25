import { type PrismaService } from "../../src/prisma/prisma.service";
import { PRESENCE_GRACE_MS, PresenceService } from "../../src/realtime/presence.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";

describe("PresenceService", () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
  };

  const publisher: jest.Mocked<
    Pick<RealtimePublisher, "userChannel" | "emitPresenceUpdated" | "emitPresenceSelfUpdated">
  > = {
    userChannel: jest.fn((userId: string) => `user:${userId}`),
    emitPresenceUpdated: jest.fn(),
    emitPresenceSelfUpdated: jest.fn(),
  };

  let service: PresenceService;
  let fetchSockets: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    service = new PresenceService(
      prisma as unknown as PrismaService,
      publisher as unknown as RealtimePublisher,
    );
    fetchSockets = jest.fn().mockResolvedValue([]);
    service.bind({
      in: () => ({ fetchSockets }),
      fetchSockets: jest.fn().mockResolvedValue([]),
    } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("maps INVISIBLE to OFFLINE even when occupied", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "INVISIBLE" });
    fetchSockets.mockResolvedValue([{ id: "s1" }]);

    await expect(service.computePublicStatus("u1")).resolves.toBe("OFFLINE");
  });

  it("returns stored availability when occupied and visible", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "BUSY" });
    fetchSockets.mockResolvedValue([{ id: "s1" }]);

    await expect(service.computePublicStatus("u1")).resolves.toBe("BUSY");
  });

  it("returns OFFLINE when unoccupied regardless of preference", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "AVAILABLE" });
    fetchSockets.mockResolvedValue([]);

    await expect(service.computePublicStatus("u1")).resolves.toBe("OFFLINE");
  });

  it("cancels OFFLINE emit when occupancy returns during grace", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "AVAILABLE" });
    fetchSockets.mockResolvedValue([]);

    service.onOccupancyDown("u1");
    fetchSockets.mockResolvedValue([{ id: "s1" }]);
    service.onOccupancyUp("u1");

    await jest.advanceTimersByTimeAsync(PRESENCE_GRACE_MS + 1);

    // onOccupancyUp emits once; grace must not emit a second OFFLINE.
    expect(publisher.emitPresenceUpdated).toHaveBeenCalledTimes(1);
    expect(publisher.emitPresenceUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ type: "presence.updated", userId: "u1", status: "AVAILABLE" }),
    );
  });

  it("emits OFFLINE after grace when still empty", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "AWAY" });
    fetchSockets.mockResolvedValue([]);

    service.onOccupancyDown("u1");
    await jest.advanceTimersByTimeAsync(PRESENCE_GRACE_MS + 1);

    expect(publisher.emitPresenceUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ type: "presence.updated", userId: "u1", status: "OFFLINE" }),
    );
  });

  it("emits self then public after availability change", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "DO_NOT_DISTURB" });
    fetchSockets.mockResolvedValue([{ id: "s1" }]);

    await service.afterAvailabilityChange("u1", "DO_NOT_DISTURB");

    expect(publisher.emitPresenceSelfUpdated).toHaveBeenCalledWith("u1", {
      type: "presence.self.updated",
      availability: "DO_NOT_DISTURB",
    });
    expect(publisher.emitPresenceUpdated).toHaveBeenCalledWith({
      type: "presence.updated",
      userId: "u1",
      status: "DO_NOT_DISTURB",
    });
    const selfOrder = publisher.emitPresenceSelfUpdated.mock.invocationCallOrder[0];
    const publicOrder = publisher.emitPresenceUpdated.mock.invocationCallOrder[0];
    expect(selfOrder).toBeLessThan(publicOrder);
  });

  it("never puts INVISIBLE on presence.updated", async () => {
    prisma.user.findUnique.mockResolvedValue({ availability: "INVISIBLE" });
    fetchSockets.mockResolvedValue([{ id: "s1" }]);

    await service.emitPublic("u1");

    expect(publisher.emitPresenceUpdated).toHaveBeenCalledWith({
      type: "presence.updated",
      userId: "u1",
      status: "OFFLINE",
    });
  });
});
