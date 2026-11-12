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

  it("re-imports dist after stop so the new handle is served", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 1 }) });
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await host.start("hello", "0.0.1", root);
      await host.stop("hello");
      await writeFile(
        join(root, "dist/index.js"),
        `
          export default {
            start(app) {
              app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 2 }) });
            },
          };
        `,
      );
      await host.start("hello", "0.0.1", root);
      const route = host.registry.lookup("hello", "GET", "/ping");
      assert.deepEqual(route?.handle({ auth: { user: null }, query: {}, body: {} }), { v: 2 });
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("reloads routes when a watched dist file changes", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 1 }) });
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await host.start("hello", "0.0.1", root);
      host.watchPlugin("hello", "0.0.1", root);
      await writeFile(
        join(root, "dist/index.js"),
        `
          export default {
            start(app) {
              app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 2 }) });
            },
          };
        `,
      );
      await waitFor(async () => {
        const route = host.registry.lookup("hello", "GET", "/ping");
        if (!route) {
          return false;
        }
        return (
          JSON.stringify(route.handle({ auth: { user: null }, query: {}, body: {} })) ===
          JSON.stringify({ v: 2 })
        );
      });
    } finally {
      host.closeWatchers();
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("does not start when dist changes while unwatched", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 1 }) });
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      host.watchPlugin("hello", "0.0.1", root);
      host.unwatchPlugin("hello");
      await writeFile(
        join(root, "dist/index.js"),
        `
          export default {
            start(app) {
              app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 2 }) });
            },
          };
        `,
      );
      await new Promise((resolve) => {
        setTimeout(resolve, 150);
      });
      assert.equal(host.isRunning("hello"), false);
      assert.equal(host.registry.lookup("hello", "GET", "/ping"), undefined);
    } finally {
      host.closeWatchers();
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("leaves the host up when a watched dist change makes start throw", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ v: 1 }) });
        },
      };
    `);
    const host = new PluginHost(silentLogger());
    try {
      await host.start("hello", "0.0.1", root);
      host.watchPlugin("hello", "0.0.1", root);
      await writeFile(
        join(root, "dist/index.js"),
        `
          export default {
            start() {
              throw new Error("boom");
            },
          };
        `,
      );
      await waitFor(async () => !host.isRunning("hello"));
      assert.equal(host.registry.lookup("hello", "GET", "/ping"), undefined);
      assert.equal(host.isWatching("hello"), true);
    } finally {
      host.closeWatchers();
      await rm(parent, { recursive: true, force: true });
    }
  });
});

async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 8000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  throw new Error("timed out waiting for host condition");
}
