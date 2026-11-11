import { ErrorCode } from "@app/contracts";
import { PluginHost } from "@app/plugin-sdk-server";
import { type Request } from "express";

import { type SessionService } from "../auth/session.service";

import { PluginGatewayController } from "./plugin-gateway.controller";

describe("PluginGatewayController", () => {
  const host = new PluginHost({
    info() {},
    warn() {},
    error() {},
  });
  const sessions = {
    authenticate: jest.fn(),
  };
  const controller = new PluginGatewayController(host, sessions as unknown as SessionService);

  beforeEach(() => {
    jest.clearAllMocks();
    host.registry.removeAll("hello");
    host.registry.register("hello", {
      method: "GET",
      path: "/ping",
      auth: "session",
      handle: (req) => ({ userId: req.auth.user?.userId }),
    });
    host.registry.register("hello", {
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
    host.registry.removeAll("hello");
    host.registry.register("hello", {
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
