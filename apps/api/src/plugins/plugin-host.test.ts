import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginHost } from "./plugin-host";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRouteRegistry } from "./plugin-route-registry";

const TEST_DB = {
  url: "postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=plugin_hello",
  schema: "plugin_hello",
  migrate: false,
};

function createHost(send?: (pluginId: string, input: { roomId: string; body: string }) => unknown) {
  const routes = new PluginRouteRegistry();
  const commands = new PluginCommandRegistry();
  const messages = new PluginMessageGateway();
  if (send) {
    messages.configure(send);
  }
  return { host: new PluginHost(routes, commands, messages), routes, commands };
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
  it("passes db url, schema, migrate, and root into start", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          globalThis.__pluginDb = { ...app.db, root: app.root };
        },
      };
    `);
    const { host } = createHost();
    try {
      await host.start("hello", "0.0.1", root, { ...TEST_DB, migrate: true });
      assert.deepEqual((globalThis as { __pluginDb?: unknown }).__pluginDb, {
        ...TEST_DB,
        migrate: true,
        root,
      });
    } finally {
      delete (globalThis as { __pluginDb?: unknown }).__pluginDb;
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("loads dist/index.js default export and registers routes", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
      };
    `);
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      assert.equal(host.isRunning("hello"), true);
      assert.ok(routes.lookup("hello", "GET", "/ping"));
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
    const { host, routes } = createHost();
    try {
      await assert.rejects(() => host.start("hello", "0.0.1", root, TEST_DB), /boom/);
      assert.equal(host.isRunning("hello"), false);
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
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
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      await assert.doesNotReject(() => host.stop("hello"));
      assert.equal(host.isRunning("hello"), false);
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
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
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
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
      await host.start("hello", "0.0.1", root, TEST_DB);
      const route = routes.lookup("hello", "GET", "/ping");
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
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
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
        const route = routes.lookup("hello", "GET", "/ping");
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

  it("reloads a watched plugin with migrate false", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          globalThis.__pluginMigrate = (globalThis.__pluginMigrate ?? []).concat(app.db.migrate);
        },
      };
    `);
    const { host } = createHost();
    try {
      await host.start("hello", "0.0.1", root, { ...TEST_DB, migrate: true });
      host.watchPlugin("hello", "0.0.1", root);
      await writeFile(
        join(root, "dist/index.js"),
        `
          export default {
            start(app) {
              globalThis.__pluginMigrate = (globalThis.__pluginMigrate ?? []).concat(app.db.migrate);
            },
          };
        `,
      );
      await waitFor(async () => {
        const flags = (globalThis as { __pluginMigrate?: boolean[] }).__pluginMigrate ?? [];
        return flags.length >= 2 && flags[1] === false;
      });
      assert.deepEqual((globalThis as { __pluginMigrate?: boolean[] }).__pluginMigrate, [
        true,
        false,
      ]);
    } finally {
      delete (globalThis as { __pluginMigrate?: boolean[] }).__pluginMigrate;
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
    const { host, routes } = createHost();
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
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
    } finally {
      host.closeWatchers();
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("registers a command and drops it on stop", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.commands.register({ name: "hello", handle: () => undefined });
        },
      };
    `);
    const { host, commands } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      assert.equal(commands.lookup("hello")?.pluginId, "hello");
      await host.stop("hello");
      assert.equal(commands.lookup("hello"), undefined);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("fails start on a duplicate command and keeps the first owner", async () => {
    const first = await writePlugin(`
      export default {
        start(app) {
          app.commands.register({ name: "hello", handle: () => undefined });
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
      };
    `);
    const second = await writePlugin(`
      export default {
        start(app) {
          app.commands.register({ name: "hello", handle: () => undefined });
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
      };
    `);
    const { host, routes, commands } = createHost();
    try {
      await host.start("hello", "0.0.1", first.root, TEST_DB);
      await assert.rejects(
        () => host.start("other", "0.0.1", second.root, TEST_DB),
        /Duplicate plugin command/,
      );
      assert.equal(host.isRunning("hello"), true);
      assert.equal(host.isRunning("other"), false);
      assert.equal(commands.lookup("hello")?.pluginId, "hello");
      assert.equal(routes.lookup("other", "GET", "/ping"), undefined);
    } finally {
      await rm(first.parent, { recursive: true, force: true });
      await rm(second.parent, { recursive: true, force: true });
    }
  });

  it("fails start on an invalid command name", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.commands.register({ name: "Hello", handle: () => undefined });
        },
      };
    `);
    const { host, commands } = createHost();
    try {
      await assert.rejects(
        () => host.start("hello", "0.0.1", root, TEST_DB),
        /command name must match/,
      );
      assert.equal(host.isRunning("hello"), false);
      assert.equal(commands.lookup("hello"), undefined);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("rejects command register after stop", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          globalThis.__pluginApp = app;
        },
      };
    `);
    const { host } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      await host.stop("hello");
      const app = (globalThis as { __pluginApp?: { commands: { register(cmd: unknown): void } } })
        .__pluginApp;
      assert.ok(app);
      assert.throws(
        () => app.commands.register({ name: "hello", handle: () => undefined }),
        /plugin is stopped/,
      );
    } finally {
      delete (globalThis as { __pluginApp?: unknown }).__pluginApp;
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("forwards pluginId on messages.send", async () => {
    const sent: { pluginId: string; roomId: string; body: string }[] = [];
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.messages.send({ roomId: "room-1", body: "selam" });
        },
      };
    `);
    const { host } = createHost((pluginId, input) => {
      sent.push({ pluginId, ...input });
    });
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      assert.deepEqual(sent, [{ pluginId: "hello", roomId: "room-1", body: "selam" }]);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("starts a plugin that does not call messages.send", async () => {
    const { parent, root } = await writePlugin(`
      export default {
        start(app) {
          app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });
        },
      };
    `);
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
      assert.equal(host.isRunning("hello"), true);
      assert.ok(routes.lookup("hello", "GET", "/ping"));
    } finally {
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
    const { host, routes } = createHost();
    try {
      await host.start("hello", "0.0.1", root, TEST_DB);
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
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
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
