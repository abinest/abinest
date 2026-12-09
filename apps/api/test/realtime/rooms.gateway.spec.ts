import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { PRESENCE_SESSION_RECHECK_MS } from "../../src/realtime/presence.service";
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

describe("RoomsGateway plugin rooms", () => {
  const prisma = {
    room: { findUnique: jest.fn() },
    membership: { findUnique: jest.fn() },
    roomParticipant: { findUnique: jest.fn() },
    pluginInstall: { findUnique: jest.fn() },
  };
  const gateway = new RoomsGateway(
    {} as never,
    prisma as never,
    new RealtimePublisher(),
    {} as never,
    {} as never,
  );
  const client = { data: { userId: "u1" }, join: jest.fn(), leave: jest.fn() };

  beforeEach(() => {
    jest.resetAllMocks();
    const actual = jest.requireActual<{ loadVisibleRoom: typeof loadVisibleRoom }>(
      "../../src/rooms/room-access",
    );
    visibility.mockImplementation(actual.loadVisibleRoom);
    prisma.room.findUnique.mockResolvedValue({
      id: "r1",
      kind: "PLUGIN",
      pluginId: "board-plugin",
      workspace: { projectId: "p1" },
    });
    prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER" });
  });

  it("joins a room of an enabled plugin", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });

    await expect(gateway.subscribe(client as never, { roomId: "r1" })).resolves.toEqual({
      roomId: "r1",
      ok: true,
    });
  });

  it("rejects a room of a disabled plugin without joining", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: false });

    await expect(gateway.subscribe(client as never, { roomId: "r1" })).resolves.toEqual({
      roomId: "r1",
      code: "ROOM_NOT_FOUND",
    });
    expect(client.join).not.toHaveBeenCalled();
  });
});

describe("RoomsGateway expired password", () => {
  const session = (passwordExpired: boolean) => ({
    sessionId: "s1",
    userId: "u1",
    email: "ali@acme.com",
    role: "USER",
    passwordExpired,
  });
  const sessions = { authenticate: jest.fn(), onSessionsRevoked: jest.fn() };
  const presence = {
    onOccupancyUp: jest.fn(),
    onOccupancyDown: jest.fn(),
    isOccupied: jest.fn(),
  };
  const gateway = new RoomsGateway(
    sessions as never,
    {} as never,
    new RealtimePublisher(),
    presence as never,
    {} as never,
  );
  const connect = () => ({
    data: {} as Record<string, unknown>,
    handshake: { headers: { cookie: "sid=raw" } },
    join: jest.fn(),
    disconnect: jest.fn(),
  });

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("refuses the handshake of a user with an expired password", async () => {
    sessions.authenticate.mockResolvedValue(session(true));
    const client = connect();

    await gateway.handleConnection(client as never);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
    expect(presence.onOccupancyUp).not.toHaveBeenCalled();
  });

  it("accepts the handshake once the password is not expired", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();

    await gateway.handleConnection(client as never);

    expect(client.disconnect).not.toHaveBeenCalled();
    expect(presence.onOccupancyUp).toHaveBeenCalledWith("u1");
    await gateway.handleDisconnect(client as never);
  });

  it("drops an open connection at the next re-check after the password expires", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();
    await gateway.handleConnection(client as never);

    sessions.authenticate.mockResolvedValue(session(true));
    await jest.advanceTimersByTimeAsync(PRESENCE_SESSION_RECHECK_MS);

    expect(sessions.authenticate).toHaveBeenLastCalledWith("raw", { slideIdle: false });
    expect(client.disconnect).toHaveBeenCalledWith(true);
    await gateway.handleDisconnect(client as never);
  });

  it("keeps the connection while the re-check finds a valid password", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();
    await gateway.handleConnection(client as never);

    await jest.advanceTimersByTimeAsync(PRESENCE_SESSION_RECHECK_MS);

    expect(client.disconnect).not.toHaveBeenCalled();
    await gateway.handleDisconnect(client as never);
  });
});

describe("RoomsGateway pending email verification", () => {
  const session = (emailVerificationPending: boolean) => ({
    sessionId: "s1",
    userId: "u1",
    email: "ali@acme.com",
    role: "USER",
    passwordExpired: false,
    emailVerificationPending,
  });
  const sessions = { authenticate: jest.fn(), onSessionsRevoked: jest.fn() };
  const presence = {
    onOccupancyUp: jest.fn(),
    onOccupancyDown: jest.fn(),
    isOccupied: jest.fn(),
  };
  const gateway = new RoomsGateway(
    sessions as never,
    {} as never,
    new RealtimePublisher(),
    presence as never,
    {} as never,
  );
  const connect = () => ({
    data: {} as Record<string, unknown>,
    handshake: { headers: { cookie: "sid=raw" } },
    join: jest.fn(),
    disconnect: jest.fn(),
  });

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("refuses the handshake of a pending user", async () => {
    sessions.authenticate.mockResolvedValue(session(true));
    const client = connect();

    await gateway.handleConnection(client as never);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
    expect(presence.onOccupancyUp).not.toHaveBeenCalled();
  });

  it("accepts the handshake once the user is verified", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();

    await gateway.handleConnection(client as never);

    expect(client.disconnect).not.toHaveBeenCalled();
    expect(presence.onOccupancyUp).toHaveBeenCalledWith("u1");
    await gateway.handleDisconnect(client as never);
  });

  it("drops an open connection at the next re-check without sliding idle expiry", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();
    await gateway.handleConnection(client as never);

    sessions.authenticate.mockResolvedValue(session(true));
    await jest.advanceTimersByTimeAsync(PRESENCE_SESSION_RECHECK_MS);

    expect(sessions.authenticate).toHaveBeenLastCalledWith("raw", { slideIdle: false });
    expect(client.disconnect).toHaveBeenCalledWith(true);
    await gateway.handleDisconnect(client as never);
  });

  it("lets the user connect again after verifying", async () => {
    sessions.authenticate.mockResolvedValue(session(true));
    await gateway.handleConnection(connect() as never);
    sessions.authenticate.mockResolvedValue(session(false));
    const client = connect();

    await gateway.handleConnection(client as never);

    expect(client.disconnect).not.toHaveBeenCalled();
    expect(client.join).toHaveBeenCalled();
    await gateway.handleDisconnect(client as never);
  });
});
