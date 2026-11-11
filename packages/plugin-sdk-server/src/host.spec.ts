import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { PluginHost } from "./host.js";

function silentLogger(): { info(): void; warn(): void; error(): void } {
  return {
    info() {},
    warn() {},
    error() {},
  };
}

async function writePlugin(source: string): Promise<{ parent: string; root: string }> {
  const parent = await mkdtemp(join(tmpdir(), "plugin-host-"));
  const root = join(parent, "hello");
  await mkdir(join(root, "dist"), { recursive: true });
  await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }));
  await writeFile(join(root, "dist/index.js"), source);
  return { parent, root };
}

describe("PluginHost", () => {
  it("loads dist/index.js default export and registers routes", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await host.start("hello", "0.0.1", root);
      assert.equal(host.isRunning("hello"), true);
      assert.ok(host.registry.lookup("hello", "GET", "/ping"));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("clears routes when start throws", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
          throw new Error("boom");
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await assert.rejects(() => host.start("hello", "0.0.1", root), /boom/);
      assert.equal(host.isRunning("hello"), false);
      assert.equal(host.registry.lookup("hello", "GET", "/ping"), undefined);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("ignores a thrown stop and still clears routes", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
        stop() {
          throw new Error("nope");
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await host.start("hello", "0.0.1", root);
      await assert.doesNotReject(() => host.stop("hello"));
      assert.equal(host.isRunning("hello"), false);
      assert.equal(host.registry.lookup("hello", "GET", "/ping"), undefined);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
