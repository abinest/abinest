import { ErrorCode } from "@abinest/contracts";
import { type PluginCommandCtx } from "@abinest/plugin-sdk-server";

import { type AppException } from "../../src/common/errors/app.exception";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";

function handle(_cmd: PluginCommandCtx): { ok: true } {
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

describe("PluginCommandRegistry", () => {
  it("registers a valid name", () => {
    const registry = new PluginCommandRegistry();
    registry.register("hello", { name: "hello", handle });
    expect(registry.lookup("hello")?.pluginId).toBe("hello");
  });

  it("rejects invalid names", () => {
    const registry = new PluginCommandRegistry();
    expectAppException(
      () => registry.register("hello", { name: "Hello", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("hello", { name: "hello_plugin", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
    expectAppException(
      () => registry.register("", { name: "hello", handle }),
      ErrorCode.VALIDATION_FAILED,
    );
  });

  it("rejects duplicate names across plugins", () => {
    const registry = new PluginCommandRegistry();
    registry.register("hello", { name: "hello", handle });
    expectAppException(
      () => registry.register("other", { name: "hello", handle }),
      ErrorCode.CONFLICT,
    );
  });

  it("stores a trimmed description and lists commands sorted by name", () => {
    const registry = new PluginCommandRegistry();
    registry.register("p", { name: "roll", description: "  Roll a die ", handle });
    registry.register("p", { name: "hello", handle });
    expect(registry.list()).toEqual([
      { name: "hello", description: null },
      { name: "roll", description: "Roll a die" },
    ]);
  });

  it("rejects blank and over-long descriptions", () => {
    const registry = new PluginCommandRegistry();
    for (const description of ["  ", "", "x".repeat(201)]) {
      expectAppException(
        () => registry.register("p", { name: "hello", description, handle }),
        ErrorCode.VALIDATION_FAILED,
      );
    }
  });

  it("removeAll drops only that plugin", () => {
    const registry = new PluginCommandRegistry();
    registry.register("hello", { name: "hello", handle });
    registry.register("other", { name: "ping", handle });
    registry.removeAll("hello");
    expect(registry.lookup("hello")).toBeUndefined();
    expect(registry.lookup("ping")?.pluginId).toBe("other");
  });
});
