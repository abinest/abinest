import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginChannelAccess } from "../../src/realtime/plugin-channel-access";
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
    new PluginChannelAccess(),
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
    new PluginChannelAccess(),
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
    new PluginChannelAccess(),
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
    new PluginChannelAccess(),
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

describe("RoomsGateway plugin channels", () => {
  const access = new PluginChannelAccess();
  const decide = jest.fn();
  const gatewayWith = (port: PluginChannelAccess) =>
    new RoomsGateway(
      {} as never,
      {} as never,
      new RealtimePublisher(),
      {} as never,
      {} as never,
      port,
    );
  const gateway = gatewayWith(access);
  const connected = () => ({
    data: { userId: "u1", rawToken: "raw" },
    disconnected: false,
    join: jest.fn(),
    leave: jest.fn(),
  });
  const input = { pluginId: "poker-plugin", channel: "session", roomId: "r1", key: "s1" };
  const name = "plugin:poker-plugin:session:r1:s1";
  const denied = { ok: false, reason: "denied" };
  const subscribe = (client: object, body: unknown = input) =>
    gateway.subscribePluginChannel(client as never, body);
  const unsubscribe = (client: object, body: unknown = input) =>
    gateway.unsubscribePluginChannel(client as never, body);

  beforeEach(() => {
    jest.resetAllMocks();
    access.configure(decide);
    decide.mockResolvedValue({ ok: true });
    visibility.mockResolvedValue({} as never);
  });

  it("asks with the session token and joins the instance and index channels", async () => {
    const client = connected();

    await expect(subscribe(client)).resolves.toEqual({ ok: true });
    expect(decide).toHaveBeenCalledWith("raw", input);
    expect(client.join.mock.calls).toEqual([[[name, "plugin-index:poker-plugin"]]]);
    expect(client.leave).not.toHaveBeenCalled();
  });

  it("joins an unscoped instance without checking any room", async () => {
    const client = connected();

    await expect(
      subscribe(client, { pluginId: "poker-plugin", channel: "session", key: "s1" }),
    ).resolves.toEqual({ ok: true });
    expect(client.join).toHaveBeenCalledWith([
      "plugin:poker-plugin:session::s1",
      "plugin-index:poker-plugin",
    ]);
    expect(visibility).not.toHaveBeenCalled();
  });

  it.each(["denied", "unavailable"])("passes on %s without joining", async (reason) => {
    decide.mockResolvedValue({ ok: false, reason });
    const client = connected();

    await expect(subscribe(client)).resolves.toEqual({ ok: false, reason });
    expect(client.join).not.toHaveBeenCalled();
  });

  it("is unavailable while the port is not configured", async () => {
    const client = connected();

    await expect(
      gatewayWith(new PluginChannelAccess()).subscribePluginChannel(client as never, input),
    ).resolves.toEqual({ ok: false, reason: "unavailable" });
    expect(client.join).not.toHaveBeenCalled();
  });

  it.each([
    ["a malformed payload", connected(), { ...input, channel: "a:b" }],
    ["a socket without a user", { ...connected(), data: {} }, input],
  ])("denies %s without asking", async (_name, client, body) => {
    await expect(subscribe(client, body)).resolves.toEqual(denied);
    expect(decide).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
  });

  it("leaves the instance when the room is lost while joining", async () => {
    visibility.mockRejectedValue(
      new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." }),
    );
    const client = connected();

    await expect(subscribe(client)).resolves.toEqual(denied);
    expect(client.leave.mock.calls).toEqual([[name]]);
  });

  it("does not join a socket that disconnected while waiting", async () => {
    const client = connected();
    decide.mockImplementation(() => {
      client.disconnected = true;
      return Promise.resolve({ ok: true });
    });

    await expect(subscribe(client)).resolves.toEqual(denied);
    expect(client.join).not.toHaveBeenCalled();
  });

  it("does not join after an unsubscribe overtook the decision", async () => {
    let grant: (ack: object) => void = () => undefined;
    decide.mockReturnValueOnce(
      new Promise((resolve) => {
        grant = resolve;
      }),
    );
    const client = connected();
    const waiting = subscribe(client);

    await unsubscribe(client);
    grant({ ok: true });

    await expect(waiting).resolves.toEqual(denied);
    expect(client.join).not.toHaveBeenCalled();
    await expect(subscribe(client)).resolves.toEqual({ ok: true });
    expect(client.join).toHaveBeenCalledTimes(1);
  });

  it("leaves only the instance channel on unsubscribe", async () => {
    const client = connected();

    await expect(unsubscribe(client)).resolves.toEqual({ ok: true });
    expect(client.leave.mock.calls).toEqual([[name]]);
  });
});
