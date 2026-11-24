import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PluginApiError } from "@abinest/plugin-sdk-panel";

import { createPluginApi, type PluginHttpRequest } from "../../src/lib/panel-plugin-api.ts";

function client(respond: (config: PluginHttpRequest) => unknown) {
  const calls: PluginHttpRequest[] = [];
  return {
    calls,
    request: async <T>(config: PluginHttpRequest) => {
      calls.push(config);
      return { data: (await respond(config)) as T };
    },
  };
}

const normalize = (error: unknown) =>
  error as { code: string; status?: number; problem?: { pluginCode?: string } };

describe("createPluginApi", () => {
  it("sends get with query under /ext/<pluginId> and resolves the body", async () => {
    const http = client(() => ({ data: [1] }));
    const api = createPluginApi("hello", http, normalize);
    assert.deepEqual(await api.get("/calls", { roomId: "r1" }), { data: [1] });
    assert.deepEqual(http.calls, [
      { method: "get", params: { roomId: "r1" }, url: "/ext/hello/calls" },
    ]);
  });

  it("sends bodies for post, put and patch, and delete without one", async () => {
    const http = client(() => ({}));
    const api = createPluginApi("hello", http, normalize);
    await api.post("/a", { x: 1 });
    await api.put("/b", { y: 2 });
    await api.patch("/c", { z: 3 });
    await api.delete("/d");
    assert.deepEqual(
      http.calls.map((c) => [c.method, c.url, c.data]),
      [
        ["post", "/ext/hello/a", { x: 1 }],
        ["put", "/ext/hello/b", { y: 2 }],
        ["patch", "/ext/hello/c", { z: 3 }],
        ["delete", "/ext/hello/d", undefined],
      ],
    );
  });

  it("rejects with status and code when the request fails", async () => {
    const http = client(() => {
      // Real HTTP clients reject with plain error-shaped objects, not Error instances.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw { code: "PLUGIN_TIMEOUT", status: 504 };
    });
    const api = createPluginApi("hello", http, normalize);
    await assert.rejects(
      () => api.get("/slow"),
      (error: unknown) =>
        error instanceof PluginApiError && error.status === 504 && error.code === "PLUGIN_TIMEOUT",
    );
  });

  it("carries the plugin's own code from a rejected request", async () => {
    const http = client(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw { code: "PLUGIN_REJECTED", status: 409, problem: { pluginCode: "POLL_CLOSED" } };
    });
    const api = createPluginApi("poll", http, normalize);
    await assert.rejects(
      () => api.post("/vote", {}),
      (error: unknown) =>
        error instanceof PluginApiError &&
        error.status === 409 &&
        error.code === "PLUGIN_REJECTED" &&
        error.pluginCode === "POLL_CLOSED",
    );
  });

  it("leaves pluginCode undefined for other failures", async () => {
    const http = client(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw { code: "PLUGIN_TIMEOUT", status: 504 };
    });
    await assert.rejects(
      () => createPluginApi("poll", http, normalize).get("/x"),
      (error: unknown) => error instanceof PluginApiError && error.pluginCode === undefined,
    );
  });

  it("rejects an escaping or relative path without sending a request", async () => {
    const http = client(() => ({}));
    const api = createPluginApi("hello", http, normalize);
    for (const path of ["/../users", "calls", "/a/%2e%2e/b", "/a/..", ""]) {
      await assert.rejects(() => api.get(path), PluginApiError);
    }
    assert.equal(http.calls.length, 0);
  });
});
