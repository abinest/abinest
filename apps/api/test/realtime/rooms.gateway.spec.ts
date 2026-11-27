import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsGateway } from "../../src/realtime/rooms.gateway";
import { loadVisibleRoom } from "../../src/rooms/room-access";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
jest.mock("../../src/rooms/room-access", () => ({ loadVisibleRoom: jest.fn() }));

const visibility = jest.mocked(loadVisibleRoom);

describe("RoomsGateway room.subscribe", () => {
  const gateway = new RoomsGateway(
    {} as never,
    {} as never,
    new RealtimePublisher(),
    {} as never,
    {} as never,
  );
  const client = {
    data: { userId: "u1" },
    join: jest.fn(),
    leave: jest.fn(),
  };
  const subscribe = () => gateway.subscribe(client as never, { roomId: "r1" });
  const notFound = () => new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("joins a visible room", async () => {
    visibility.mockResolvedValue({} as never);

    await expect(subscribe()).resolves.toEqual({ roomId: "r1", ok: true });
    expect(client.join).toHaveBeenCalledWith("room:r1");
    expect(client.leave).not.toHaveBeenCalled();
  });

  it("rejects a room the caller cannot see without joining", async () => {
    visibility.mockRejectedValue(notFound());

    await expect(subscribe()).resolves.toEqual({ roomId: "r1", code: "ROOM_NOT_FOUND" });
    expect(client.join).not.toHaveBeenCalled();
  });

  it("leaves again when access is lost while joining", async () => {
    visibility.mockResolvedValueOnce({} as never).mockRejectedValueOnce(notFound());

    await expect(subscribe()).resolves.toEqual({ roomId: "r1", code: "ROOM_NOT_FOUND" });
    expect(client.leave).toHaveBeenCalledWith("room:r1");
  });
});
