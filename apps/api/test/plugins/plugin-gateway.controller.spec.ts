import { ErrorCode } from "@abinest/contracts";
import { type Request } from "express";

import { type SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { PluginGatewayController } from "../../src/plugins/plugin-gateway.controller";
import { type PluginRouteAccess } from "../../src/plugins/plugin-route-access";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";

describe("PluginGatewayController", () => {
  const routes = new PluginRouteRegistry();
  const sessions = {
    authenticate: jest.fn(),
  };
  const access = { resolve: jest.fn() };
  const controller = new PluginGatewayController(
    routes,
    sessions as unknown as SessionService,
    access as unknown as PluginRouteAccess,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    access.resolve.mockResolvedValue({ room: null, embed: null });
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/ping",
      auth: "session",
      handle: (req) => ({ userId: req.auth.user?.userId, room: req.room, embed: req.embed }),
    });
    routes.register("hello", {
      method: "GET",
      path: "/health",
      auth: "public",
      handle: (req) => ({ user: req.auth.user }),
    });
  });

  it("returns userId for a session ping", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "a@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const body = await controller.dispatch("hello", "ping", {
      method: "GET",
      cookies: { sid: "raw" },
      query: {},
      body: undefined,
    } as unknown as Request);
    // An unscoped route never receives a room or an embed.
    expect(body).toEqual({ userId: "u1", room: null, embed: null });
  });

  it("does not run handle when the session is missing", async () => {
    sessions.authenticate.mockRejectedValue({ code: ErrorCode.UNAUTHORIZED });
    await expect(
      controller.dispatch("hello", "ping", {
        method: "GET",
        cookies: {},
        query: {},
        body: undefined,
      } as unknown as Request),
    ).rejects.toMatchObject({ code: ErrorCode.UNAUTHORIZED });
  });

  it("runs public GET unauthenticated with null user", async () => {
    const body = await controller.dispatch("hello", "health", {
      method: "GET",
      cookies: {},
      query: {},
      body: undefined,
    } as unknown as Request);
    expect(sessions.authenticate).not.toHaveBeenCalled();
    expect(body).toEqual({ user: null });
  });

  it("returns {} when handle returns undefined", async () => {
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/empty",
      auth: "public",
      handle: () => undefined,
    });
    const body = await controller.dispatch("hello", "empty", {
      method: "GET",
      cookies: {},
      query: {},
      body: undefined,
    } as unknown as Request);
    expect(body).toEqual({});
  });

  it("passes the access target to handle for a session route", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "a@example.com",
      role: "USER",
      sessionId: "s1",
    });
    access.resolve.mockResolvedValue({
      room: { id: "r1", kind: "CHAT", archived: false },
      embed: { id: "e1", kind: "poll", ref: "p1" },
    });
    routes.register("hello", {
      method: "POST",
      path: "/votes",
      scope: "embed",
      handle: (req) => ({ room: req.room, embed: req.embed }),
    });
    const body = await controller.dispatch("hello", "votes", {
      method: "POST",
      cookies: { sid: "raw" },
      query: {},
      body: { embedId: "e1" },
    } as unknown as Request);
    expect(access.resolve).toHaveBeenCalledWith(
      expect.objectContaining({ pluginId: "hello", scope: "embed" }),
      { userId: "u1", email: "a@example.com", role: "USER" },
      expect.objectContaining({ method: "POST", body: { embedId: "e1" } }),
    );
    expect(body).toEqual({
      room: { id: "r1", kind: "CHAT", archived: false },
      embed: { id: "e1", kind: "poll", ref: "p1" },
    });
  });

  it("does not run handle when access is denied", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "a@example.com",
      role: "USER",
      sessionId: "s1",
    });
    access.resolve.mockRejectedValue(new AppException(ErrorCode.ROOM_NOT_FOUND));
    const handle = jest.fn();
    routes.register("hello", { method: "POST", path: "/polls", scope: "room", handle });
    await expect(
      controller.dispatch("hello", "polls", {
        method: "POST",
        cookies: { sid: "raw" },
        query: {},
        body: { roomId: "r9" },
      } as unknown as Request),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_NOT_FOUND });
    expect(handle).not.toHaveBeenCalled();
  });

  it("gives public routes a null room and embed without resolving access", async () => {
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/health",
      auth: "public",
      handle: (req) => ({ room: req.room, embed: req.embed }),
    });
    const body = await controller.dispatch("hello", "health", {
      method: "GET",
      cookies: {},
      query: {},
      body: undefined,
    } as unknown as Request);
    expect(access.resolve).not.toHaveBeenCalled();
    expect(body).toEqual({ room: null, embed: null });
  });
});
