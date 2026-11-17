import { ErrorCode } from "@abinest/contracts";
import { type Request } from "express";

import { type SessionService } from "../../src/auth/session.service";
import { PluginGatewayController } from "../../src/plugins/plugin-gateway.controller";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";

describe("PluginGatewayController", () => {
  const routes = new PluginRouteRegistry();
  const sessions = {
    authenticate: jest.fn(),
  };
  const controller = new PluginGatewayController(routes, sessions as unknown as SessionService);

  beforeEach(() => {
    jest.clearAllMocks();
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/ping",
      auth: "session",
      handle: (req) => ({ userId: req.auth.user?.userId }),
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
    expect(body).toEqual({ userId: "u1" });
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
});
