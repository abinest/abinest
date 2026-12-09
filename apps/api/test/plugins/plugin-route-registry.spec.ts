import { ErrorCode } from "@abinest/contracts";
import { type PluginReqCtx } from "@abinest/plugin-sdk-server";

import { type AppException } from "../../src/common/errors/app.exception";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";

function handle(_req: PluginReqCtx): { ok: true } {
  return { ok: true };
}

function expectAppException(fn: () => void, code: ErrorCode): void {
  try {
    fn();
  } catch (error) {
    expect(error).toMatchObject({ code } satisfies Partial<AppException>);
    return;
  }
  throw new Error("expected AppException");
}

describe("PluginRouteRegistry", () => {
  it("rejects .. /api :id, root, and trailing slash", () => {
    const registry = new PluginRouteRegistry();
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("", { method: "GET", path: "/ping", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/../x", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/api/x", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/:id", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/ping/", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
  });

  it("rejects duplicate method+path", () => {
    const registry = new PluginRouteRegistry();
    registry.register("hello", { method: "GET", path: "/ping", handle });
    expectAppException(
      () => registry.register("hello", { method: "GET", path: "/ping", handle }),
      ErrorCode.CONFLICT,
    );
  });

  it("rejects public on POST", () => {
    const registry = new PluginRouteRegistry();
    expectAppException(
      () => registry.register("hello", { method: "POST", path: "/ping", auth: "public", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
  });

  it("allows two plugins to share a relative path", () => {
    const registry = new PluginRouteRegistry();
    registry.register("hello", { method: "GET", path: "/ping", handle });
    registry.register("other", { method: "GET", path: "/ping", handle });
    expect(registry.lookup("hello", "GET", "/ping")).toBeDefined();
    expect(registry.lookup("other", "GET", "/ping")).toBeDefined();
  });

  describe("scope", () => {
    const route = { method: "POST", path: "/votes", handle } as const;

    it("accepts a scoped session route with room kinds", () => {
      const registry = new PluginRouteRegistry();
      registry.register("poll", { ...route, scope: "embed", roomKinds: ["CHAT", "GROUP"] });
      expect(registry.lookup("poll", "POST", "/votes")).toMatchObject({
        scope: "embed",
        roomKinds: ["CHAT", "GROUP"],
      });
    });

    it("accepts plugin rooms in roomKinds", () => {
      const registry = new PluginRouteRegistry();
      registry.register("poll", { ...route, scope: "room", roomKinds: ["PLUGIN"] });
      expect(registry.lookup("poll", "POST", "/votes")).toMatchObject({ roomKinds: ["PLUGIN"] });
    });

    it("leaves an unscoped route without scope", () => {
      const registry = new PluginRouteRegistry();
      registry.register("poll", route);
      expect(registry.lookup("poll", "POST", "/votes")?.scope).toBeUndefined();
    });

    it("rejects a scoped public route", () => {
      const registry = new PluginRouteRegistry();
      expectAppException(
        () =>
          registry.register("poll", {
            method: "GET",
            path: "/x",
            auth: "public",
            scope: "room",
            handle,
          }),
        ErrorCode.VALIDATION_FAILED,
      );
    });

    it("rejects roomKinds without scope", () => {
      const registry = new PluginRouteRegistry();
      expectAppException(
        () => registry.register("poll", { ...route, roomKinds: ["CHAT"] }),
        ErrorCode.VALIDATION_FAILED,
      );
    });

    it("rejects an unknown scope", () => {
      const registry = new PluginRouteRegistry();
      expectAppException(
        () => registry.register("poll", { ...route, scope: "message" as "room" }),
        ErrorCode.VALIDATION_FAILED,
      );
    });

    it("rejects empty, duplicate and unknown room kinds", () => {
      const registry = new PluginRouteRegistry();
      for (const roomKinds of [[], ["CHAT", "CHAT"], ["DM"]] as unknown as "CHAT"[][]) {
        expectAppException(
          () => registry.register("poll", { ...route, scope: "room", roomKinds }),
          ErrorCode.VALIDATION_FAILED,
        );
      }
    });
  });
});
