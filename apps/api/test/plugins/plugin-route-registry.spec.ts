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
});
