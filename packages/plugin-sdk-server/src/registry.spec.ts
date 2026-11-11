import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DuplicatePluginRouteError,
  InvalidPluginRouteError,
  PluginRouteRegistry,
} from "./registry.js";
import { type PluginReqCtx } from "./types.js";

function handle(_req: PluginReqCtx): { ok: true } {
  return { ok: true };
}

describe("PluginRouteRegistry", () => {
  it("rejects .. /api :id, root, and trailing slash", () => {
    const registry = new PluginRouteRegistry();
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/", handle }),
      InvalidPluginRouteError,
    );
    assert.throws(
      () => registry.register("", { method: "GET", path: "/ping", handle }),
      InvalidPluginRouteError,
    );
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/../x", handle }),
      InvalidPluginRouteError,
    );
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/api/x", handle }),
      InvalidPluginRouteError,
    );
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/:id", handle }),
      InvalidPluginRouteError,
    );
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/ping/", handle }),
      InvalidPluginRouteError,
    );
  });

  it("rejects duplicate method+path", () => {
    const registry = new PluginRouteRegistry();
    registry.register("hello", { method: "GET", path: "/ping", handle });
    assert.throws(
      () => registry.register("hello", { method: "GET", path: "/ping", handle }),
      DuplicatePluginRouteError,
    );
  });

  it("rejects public on POST", () => {
    const registry = new PluginRouteRegistry();
    assert.throws(
      () => registry.register("hello", { method: "POST", path: "/ping", auth: "public", handle }),
      InvalidPluginRouteError,
    );
  });

  it("allows two plugins to share a relative path", () => {
    const registry = new PluginRouteRegistry();
    registry.register("hello", { method: "GET", path: "/ping", handle });
    registry.register("other", { method: "GET", path: "/ping", handle });
    assert.ok(registry.lookup("hello", "GET", "/ping"));
    assert.ok(registry.lookup("other", "GET", "/ping"));
  });
});
