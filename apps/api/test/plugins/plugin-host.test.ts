import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  type AppConfigService,
  type PluginWorkerConfig,
} from "../../src/config/app-config.service";
import { type PluginChannelsService } from "../../src/plugin-channels/plugin-channels.service";
import { type PluginLookupsService } from "../../src/plugin-lookups/plugin-lookups.service";
import { PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";
import { PluginChannelRegistry } from "../../src/plugins/plugin-channel-registry";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginEmbedGateway } from "../../src/plugins/plugin-embed-gateway";
import { PluginHost } from "../../src/plugins/plugin-host";
import { PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";
import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";
import { type PluginHostVersions } from "../../src/plugins/plugins.types";
import { PluginChannelAccess } from "../../src/realtime/plugin-channel-access";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";

const TEST_DB = {
  url: "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=p_hello",
  schema: "p_hello",
  migrate: false,
};

const REQ = { auth: { user: null }, query: {}, body: {}, room: null, embed: null };

const BASE_CONFIG: PluginWorkerConfig = {
  startTimeoutMs: 10_000,
  stopTimeoutMs: 1_000,
  invokeTimeoutMs: 1_000,
  pingIntervalMs: 50,
  pingMaxMisses: 3,
  maxOldGenerationSizeMb: 256,
};

const PING_ROUTE = `app.routes.register({ method: "GET", path: "/ping", handle: () => ({ ok: true }) });`;

interface HostOptions {
  pluginsDir?: string;
  failSchema?: boolean;
  send?: (pluginId: string, input: { roomId: string; body: string }) => unknown;
  config?: Partial<PluginWorkerConfig>;
  versions?: PluginHostVersions;
  embeds?: Parameters<PluginEmbedGateway["configure"]>[0];
  channelHandlers?: Parameters<PluginChannelGateway["configure"]>[0];
  lookups?: Parameters<PluginLookupGateway["configure"]>[0];
}

function createHost(options: HostOptions = {}) {
  const routes = new PluginRouteRegistry();
  const commands = new PluginCommandRegistry();
  const roomTypes = new PluginRoomTypeRegistry();
  const channels = new PluginChannelRegistry();
  const messages = new PluginMessageGateway();
  if (options.send) {
    messages.configure(options.send);
  }
  const embeds = new PluginEmbedGateway();
  if (options.embeds) {
    embeds.configure(options.embeds);
  }
  const channelGateway = new PluginChannelGateway();
  if (options.channelHandlers) {
    channelGateway.configure(options.channelHandlers);
  }
  const lookups = new PluginLookupGateway();
  if (options.lookups) {
    lookups.configure(options.lookups);
  }
  const config = {
    pluginWorker: { ...BASE_CONFIG, ...options.config },
    pluginsDir: options.pluginsDir ?? "/tmp/unused-plugins",
    databaseUrl: "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=public",
  } as unknown as AppConfigService;
  const sql: string[] = [];
  const ddl = async (statement: string) => {
    sql.push(statement);
    if (options.failSchema) {
      throw new Error("cannot create schema");
    }
  };
  const host = new PluginHost(
    routes,
    commands,
    roomTypes,
    channels,
    messages,
    embeds,
    channelGateway,
    lookups,
    config,
    ddl,
    options.versions ?? { abinest: "0.3.0" },
  );
  return { host, routes, commands, roomTypes, channels, channelGateway, sql };
}

// The generated Prisma client is ESM and cannot load under this runner, so the module that
// imports it is replaced before the service is loaded.
function loadWithStubPrisma<T>(modulePath: string): T {
  const load = createRequire(__filename);
  const prismaServicePath = load.resolve("../../src/prisma/prisma.service");
  load.cache[prismaServicePath] = {
    id: prismaServicePath,
    filename: prismaServicePath,
    loaded: true,
    exports: { PrismaService: class PrismaService {} },
  } as never;
  return load(modulePath) as T;
}

function loadChannelsService(): typeof PluginChannelsService {
  return loadWithStubPrisma<{ PluginChannelsService: typeof PluginChannelsService }>(
    "../../src/plugin-channels/plugin-channels.service",
  ).PluginChannelsService;
}

function loadLookupsService(): typeof PluginLookupsService {
  return loadWithStubPrisma<{ PluginLookupsService: typeof PluginLookupsService }>(
    "../../src/plugin-lookups/plugin-lookups.service",
  ).PluginLookupsService;
}

function launchPlugin(
  host: PluginHost,
  pluginId: string,
  root: string,
  options: { version?: string; storage?: boolean } = {},
): Promise<boolean> {
  return host.launch({
    pluginId,
    root,
    manifest: {
      id: pluginId,
      version: options.version ?? "0.0.1",
      engines: { abinest: "^0.2.0" },
      storage: options.storage,
    },
  });
}

async function writePlugin(source: string): Promise<{ parent: string; root: string }> {
  const parent = await mkdtemp(join(tmpdir(), "plugin-host-"));
  const root = join(parent, "hello");
  await mkdir(join(root, "dist"), { recursive: true });
  await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }));
  await writeFile(join(root, "dist/index.js"), source);
  return { parent, root };
}

function plugin(startBody: string, extra = ""): string {
  return `export default { async start(app) { ${startBody} }, ${extra} };`;
}

async function call(routes: PluginRouteRegistry, path: string, pluginId = "hello") {
  const route = routes.lookup(pluginId, "GET", path);
  assert.ok(route, `route ${path} is registered`);
  return route.handle(REQ);
}

async function waitFor(predicate: () => boolean, ms = 3_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > deadline) {
      assert.fail("condition not met in time");
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  }
}

async function withPlugin(
  source: string,
  options: HostOptions,
  run: (ctx: ReturnType<typeof createHost> & { root: string }) => Promise<void>,
): Promise<void> {
  const { parent, root } = await writePlugin(source);
  const ctx = createHost(options);
  try {
    await run({ ...ctx, root });
  } finally {
    await ctx.host.stop("hello");
    await ctx.host.stop("other");
    await rm(parent, { recursive: true, force: true });
  }
}

describe("PluginHost (worker threads)", () => {
  it("passes db url, schema, migrate, and root into start", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/db", handle: () => ({ ...app.db, root: app.root, id: app.pluginId, version: app.version }) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root, { storage: true });
        assert.deepEqual(await call(routes, "/db"), {
          ...TEST_DB,
          migrate: true,
          root,
          id: "hello",
          version: "0.0.1",
        });
      },
    );
  });

  it("runs handlers off the main thread", async () => {
    await withPlugin(
      plugin(
        `const { isMainThread } = await import("node:worker_threads"); app.routes.register({ method: "GET", path: "/t", handle: () => ({ isMainThread }) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(await call(routes, "/t"), { isMainThread: false });
      },
    );
  });

  it("loads dist/index.js default export and registers routes", async () => {
    await withPlugin(plugin(PING_ROUTE), {}, async ({ host, routes, root }) => {
      await launchPlugin(host, "hello", root);
      assert.equal(host.isRunning("hello"), true);
      assert.deepEqual(await call(routes, "/ping"), { ok: true });
    });
  });

  it("clears routes when start throws", async () => {
    await withPlugin(
      plugin(`${PING_ROUTE} throw new Error("boom");`),
      {},
      async ({ host, routes, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(host.isRunning("hello"), false);
        assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
      },
    );
  });

  it("fails start for an invalid default export", async () => {
    await withPlugin(`export default { nope: true };`, {}, async ({ host, root }) => {
      assert.equal(await launchPlugin(host, "hello", root), false);
      assert.equal(host.isRunning("hello"), false);
    });
  });

  it("fails start on a missing entry file", async () => {
    await withPlugin(plugin(PING_ROUTE), {}, async ({ host, root }) => {
      await rm(join(root, "dist/index.js"));
      assert.equal(await launchPlugin(host, "hello", root), false);
      assert.equal(host.isRunning("hello"), false);
    });
  });

  it("ignores a thrown stop and still clears routes", async () => {
    await withPlugin(
      plugin(PING_ROUTE, `stop() { throw new Error("nope"); }`),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.doesNotReject(() => host.stop("hello"));
        assert.equal(host.isRunning("hello"), false);
        assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
      },
    );
  });

  it("terminates the worker when stop never settles", async () => {
    await withPlugin(
      plugin(PING_ROUTE, `stop() { return new Promise(() => {}); }`),
      { config: { stopTimeoutMs: 150 } },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        const started = Date.now();
        await host.stop("hello");
        assert.ok(Date.now() - started < 2_000);
        assert.equal(host.isRunning("hello"), false);
        assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
      },
    );
  });

  it("fails start and terminates when start never settles", async () => {
    await withPlugin(
      plugin(`await new Promise(() => {});`),
      { config: { startTimeoutMs: 200 } },
      async ({ host, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(host.isRunning("hello"), false);
      },
    );
  });

  it("loads the new dist on a fresh start after stop", async () => {
    await withPlugin(
      plugin(`app.routes.register({ method: "GET", path: "/v", handle: () => ({ v: 1 }) });`),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await host.stop("hello");
        await writeFile(
          join(root, "dist/index.js"),
          plugin(`app.routes.register({ method: "GET", path: "/v", handle: () => ({ v: 2 }) });`),
        );
        await launchPlugin(host, "hello", root);
        assert.deepEqual(await call(routes, "/v"), { v: 2 });
      },
    );
  });

  it("keeps the previous handle when dist changes without a new start", async () => {
    await withPlugin(
      plugin(`app.routes.register({ method: "GET", path: "/v", handle: () => ({ v: 1 }) });`),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await writeFile(
          join(root, "dist/index.js"),
          plugin(`app.routes.register({ method: "GET", path: "/v", handle: () => ({ v: 2 }) });`),
        );
        await new Promise((resolve) => {
          setTimeout(resolve, 100);
        });
        assert.deepEqual(await call(routes, "/v"), { v: 1 });
      },
    );
  });

  it("registers a command and drops it on stop", async () => {
    await withPlugin(
      plugin(`app.commands.register({ name: "hello", handle: () => undefined });`),
      {},
      async ({ host, commands, root }) => {
        await launchPlugin(host, "hello", root);
        assert.equal(commands.lookup("hello")?.pluginId, "hello");
        await host.stop("hello");
        assert.equal(commands.lookup("hello"), undefined);
      },
    );
  });

  it("fails start on a duplicate command and keeps the first owner", async () => {
    const source = plugin(
      `app.commands.register({ name: "hello", handle: () => undefined }); ${PING_ROUTE}`,
    );
    const second = await writePlugin(source);
    try {
      await withPlugin(source, {}, async ({ host, routes, commands, root }) => {
        await launchPlugin(host, "hello", root);
        assert.equal(await launchPlugin(host, "other", second.root), false);
        assert.equal(host.isRunning("hello"), true);
        assert.equal(host.isRunning("other"), false);
        assert.equal(commands.lookup("hello")?.pluginId, "hello");
        assert.equal(routes.lookup("other", "GET", "/ping"), undefined);
        assert.deepEqual(await call(routes, "/ping"), { ok: true });
      });
    } finally {
      await rm(second.parent, { recursive: true, force: true });
    }
  });

  it("fails start on an invalid command name", async () => {
    await withPlugin(
      plugin(`app.commands.register({ name: "Hello", handle: () => undefined });`),
      {},
      async ({ host, commands, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(host.isRunning("hello"), false);
        assert.equal(commands.lookup("hello"), undefined);
      },
    );
  });

  it("keeps a command description and fails start on a blank one", async () => {
    await withPlugin(
      plugin(
        `app.commands.register({ name: "hello", description: "Say hello", handle: () => undefined });`,
      ),
      {},
      async ({ host, commands, root }) => {
        await launchPlugin(host, "hello", root);
        assert.equal(commands.lookup("hello")?.description, "Say hello");
      },
    );
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/ok", handle: () => 1 });
         app.commands.register({ name: "hello", description: "  ", handle: () => undefined });`,
      ),
      {},
      async ({ host, routes, commands, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(host.isRunning("hello"), false);
        assert.equal(commands.lookup("hello"), undefined);
        assert.equal(routes.lookup("hello", "GET", "/ok"), undefined);
      },
    );
  });

  it("registers nothing when one registration is invalid", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/ok", handle: () => 1 });
         app.routes.register({ method: "POST", path: "/x", auth: "public", handle: () => 1 });
         app.commands.register({ name: "hello", handle: () => undefined });`,
      ),
      {},
      async ({ host, routes, commands, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(host.isRunning("hello"), false);
        assert.equal(routes.lookup("hello", "GET", "/ok"), undefined);
        assert.equal(commands.lookup("hello"), undefined);
      },
    );
  });

  it("fails start on a duplicate route in one plugin", async () => {
    await withPlugin(plugin(`${PING_ROUTE} ${PING_ROUTE}`), {}, async ({ host, routes, root }) => {
      assert.equal(await launchPlugin(host, "hello", root), false);
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
    });
  });

  it("rejects registration after start has returned", async () => {
    await withPlugin(
      plugin(
        `globalThis.__app = app;
         app.routes.register({ method: "GET", path: "/late", handle: () => {
           globalThis.__app.routes.register({ method: "GET", path: "/more", handle: () => 1 });
         } });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/late"), /plugin is stopped/);
        assert.equal(routes.lookup("hello", "GET", "/more"), undefined);
      },
    );
  });

  it("commits channels with their authorize running in the worker and drops them on stop", async () => {
    await withPlugin(
      plugin(
        `app.realtime.registerChannel({ name: "cards", scope: "room", roomKinds: ["CHAT"] });
         app.realtime.registerChannel({ name: "session", authorize: (ctx) => ctx.key === "s1" });`,
      ),
      {},
      async ({ host, channels, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), true);
        const cards = channels.get("hello", "cards");
        assert.equal(cards?.scope, "room");
        assert.deepEqual(cards.roomKinds, ["CHAT"]);
        assert.equal(cards.authorize, undefined);

        const authorize = channels.get("hello", "session")?.authorize;
        assert.ok(authorize);
        const user = { userId: "u1", email: "a@example.com", role: "USER" as const };
        assert.equal(await authorize({ user, room: null, key: "s1" }), true);
        assert.equal(await authorize({ user, room: null, key: "s2" }), false);

        await host.stop("hello");
        assert.equal(channels.get("hello", "cards"), undefined);
        assert.equal(channels.get("hello", "session"), undefined);
      },
    );
  });

  for (const [name, declaration] of [
    ["an unscoped channel without authorize", `{ name: "session" }`],
    [
      "roomKinds without a scope",
      `{ name: "session", roomKinds: ["CHAT"], authorize: () => true }`,
    ],
    ["a duplicate channel name", `{ name: "cards", scope: "room" }`],
  ]) {
    it(`registers nothing when start declares ${name}`, async () => {
      await withPlugin(
        plugin(
          `${PING_ROUTE}
           app.realtime.registerChannel({ name: "cards", scope: "room" });
           app.realtime.registerChannel(${declaration});`,
        ),
        {},
        async ({ host, routes, channels, root }) => {
          assert.equal(await launchPlugin(host, "hello", root), false);
          assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
          assert.equal(channels.get("hello", "cards"), undefined);
        },
      );
    });
  }

  it("drops the channels of a worker that dies", async () => {
    await withPlugin(
      plugin(
        `app.realtime.registerChannel({ name: "cards", scope: "room" });
         app.routes.register({ method: "GET", path: "/exit", handle: () => process.exit(1) });`,
      ),
      {},
      async ({ host, routes, channels, root }) => {
        await launchPlugin(host, "hello", root);
        assert.ok(channels.get("hello", "cards"));

        await assert.rejects(() => call(routes, "/exit"));
        await waitFor(() => !host.isRunning("hello"));

        assert.equal(channels.get("hello", "cards"), undefined);
      },
    );
  });

  it("rejects a channel registered after start has returned", async () => {
    await withPlugin(
      plugin(
        `globalThis.__app = app;
         app.routes.register({ method: "GET", path: "/late", handle: () => {
           globalThis.__app.realtime.registerChannel({ name: "cards", scope: "room" });
         } });`,
      ),
      {},
      async ({ host, routes, channels, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/late"), /plugin is stopped/);
        assert.equal(channels.get("hello", "cards"), undefined);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("forwards pluginId and the same input on publish, kick and close", async () => {
    const calls: unknown[] = [];
    const record = (name: string) => async (pluginId: string, input: unknown) => {
      calls.push([name, pluginId, input]);
    };
    await withPlugin(
      plugin(
        `await app.realtime.publish({ channel: "cards", roomId: "r5", event: "card.moved", data: { cardId: "c1" } });
         await app.realtime.kick({ channel: "session", key: "s1", userId: "u2" });
         await app.realtime.close({ channel: "session", key: "s1" });`,
      ),
      {
        channelHandlers: {
          publish: record("publish"),
          kick: record("kick"),
          close: record("close"),
          evict: async () => undefined,
        },
      },
      async ({ host, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), true);
        assert.deepEqual(calls, [
          [
            "publish",
            "hello",
            { channel: "cards", roomId: "r5", event: "card.moved", data: { cardId: "c1" } },
          ],
          ["kick", "hello", { channel: "session", key: "s1", userId: "u2" }],
          ["close", "hello", { channel: "session", key: "s1" }],
        ]);
      },
    );
  });

  it("rejects publish in the worker for a channel the plugin never registered", async () => {
    const sent: unknown[] = [];
    const publisher = new RealtimePublisher();
    publisher.bind({
      to: (name: string) => ({ emit: (...args: unknown[]) => sent.push([name, ...args]) }),
    } as never);
    const ChannelsService = loadChannelsService();

    await withPlugin(
      plugin(
        `app.realtime.registerChannel({ name: "cards", scope: "room" });
         app.routes.register({ method: "GET", path: "/publish", handle: () => app.realtime.publish({ channel: "cards", roomId: "r1", event: "card.moved", data: {} }) });
         app.routes.register({ method: "GET", path: "/unknown", handle: () => app.realtime.publish({ channel: "other", key: "s1", event: "card.moved", data: {} }) });`,
      ),
      {},
      async ({ host, routes, channels, channelGateway, root }) => {
        channelGateway.configure(
          new ChannelsService(
            {} as never,
            {} as never,
            channels,
            publisher,
            new PluginChannelAccess(),
          ),
        );
        assert.equal(await launchPlugin(host, "hello", root), true);

        await assert.rejects(() => call(routes, "/unknown"), /Unknown channel/);
        assert.deepEqual(sent, []);
        await call(routes, "/publish");
        assert.equal(sent.length, 1);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("rejects publish in the worker before the gateway is configured", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/e", handle: () => app.realtime.publish({ channel: "cards", roomId: "r1", event: "card.moved", data: {} }) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/e"), /not configured/);
      },
    );
  });

  it("evicts the plugin's channels when its worker exits or is stopped", async () => {
    const evicted: string[] = [];
    const unused = async () => undefined;
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/exit", handle: () => process.exit(1) });`,
      ),
      {
        channelHandlers: {
          publish: unused,
          kick: unused,
          close: unused,
          evict: async (pluginId) => {
            evicted.push(pluginId);
          },
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/exit"));
        await waitFor(() => !host.isRunning("hello"));
        assert.deepEqual(evicted, ["hello"]);

        await launchPlugin(host, "hello", root);
        await host.stop("hello");
        assert.deepEqual(evicted, ["hello", "hello"]);
      },
    );
  });

  it("forwards pluginId on messages.send and returns the host result", async () => {
    const sent: { pluginId: string; roomId: string; body: string }[] = [];
    await withPlugin(
      plugin(
        `const out = await app.messages.send({ roomId: "room-1", body: "selam" });
         app.routes.register({ method: "GET", path: "/sent", handle: () => out });`,
      ),
      {
        send: (pluginId, input) => {
          sent.push({ pluginId, ...input });
          return { id: "m1" };
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(sent, [{ pluginId: "hello", roomId: "room-1", body: "selam" }]);
        assert.deepEqual(await call(routes, "/sent"), { id: "m1" });
      },
    );
  });

  it("registers a scoped route with its scope and room kinds", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "POST", path: "/votes", scope: "embed", roomKinds: ["CHAT", "GROUP"], handle: () => ({ ok: true }) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(routes.lookup("hello", "POST", "/votes")?.roomKinds, ["CHAT", "GROUP"]);
        assert.equal(routes.lookup("hello", "POST", "/votes")?.scope, "embed");
      },
    );
  });

  it("fails start when a route declares roomKinds without a scope", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "POST", path: "/votes", roomKinds: ["CHAT"], handle: () => ({}) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        assert.equal(await launchPlugin(host, "hello", root), false);
        assert.equal(routes.lookup("hello", "POST", "/votes"), undefined);
      },
    );
  });

  it("forwards pluginId on embeds.create and offers no embeds.publish", async () => {
    const calls: unknown[] = [];
    await withPlugin(
      plugin(
        `const made = await app.embeds.create({ roomId: "r1", kind: "poll", ref: "p1" });
         app.routes.register({ method: "GET", path: "/e", handle: () => ({ ...made, publish: typeof app.embeds.publish }) });`,
      ),
      {
        embeds: {
          create: (pluginId, input) => {
            calls.push(["create", pluginId, input]);
            return Promise.resolve({ id: "cm3x" });
          },
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(calls, [["create", "hello", { roomId: "r1", kind: "poll", ref: "p1" }]]);
        assert.deepEqual(await call(routes, "/e"), { id: "cm3x", publish: "undefined" });
      },
    );
  });

  it("rejects embeds.create in the worker when the host refuses", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/e", handle: () => app.embeds.create({ roomId: "r", kind: "poll", ref: "p" }) });`,
      ),
      {
        embeds: {
          create: () => Promise.reject(new Error("room archived")),
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/e"), /room archived/);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("forwards every lookup with the same arguments and returns the host's results", async () => {
    const user = {
      id: "u1",
      email: "a@example.com",
      name: "Ada",
      avatarUpdatedAt: null,
      bot: false,
    };
    const project = { id: "p1", name: "Acme", slug: "acme", description: null };
    const room = {
      id: "r1",
      kind: "CHAT" as const,
      name: "general",
      archived: false,
      projectId: "p1",
      plugin: null,
    };
    const members = {
      data: [{ ...user, role: "ADMIN" as const }],
      nextCursor: null,
      hasMore: false,
    };
    const participants = { data: [user], nextCursor: "c1", hasMore: true };
    const calls: unknown[] = [];
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/lookups", handle: async () => ({
           users: await app.users.get(["u1", "u2"]),
           search: await app.users.search("ada"),
           project: await app.projects.get("p1"),
           members: await app.projects.members("p1", { limit: 10 }),
           room: await app.rooms.get("r1"),
           participants: await app.rooms.participants("r1"),
         }) });`,
      ),
      {
        lookups: {
          lookupUsers: async (ids) => {
            calls.push(["lookupUsers", ids]);
            return [user];
          },
          searchUsers: async (query) => {
            calls.push(["searchUsers", query]);
            return [user];
          },
          getProject: async (projectId) => {
            calls.push(["getProject", projectId]);
            return project;
          },
          listProjectMembers: async (projectId, page) => {
            calls.push(["listProjectMembers", projectId, page]);
            return members;
          },
          getRoom: async (roomId) => {
            calls.push(["getRoom", roomId]);
            return room;
          },
          listRoomParticipants: async (roomId, page) => {
            calls.push(["listRoomParticipants", roomId, page]);
            return participants;
          },
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(await call(routes, "/lookups"), {
          users: [user],
          search: [user],
          project,
          members,
          room,
          participants,
        });
        assert.deepEqual(calls, [
          ["lookupUsers", ["u1", "u2"]],
          ["searchUsers", "ada"],
          ["getProject", "p1"],
          ["listProjectMembers", "p1", { limit: 10 }],
          ["getRoom", "r1"],
          ["listRoomParticipants", "r1", undefined],
        ]);
      },
    );
  });

  it("rejects a lookup in the worker with the host's error message", async () => {
    const reject = () => Promise.reject(new Error("PROJECT_NOT_FOUND"));
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/m", handle: () => app.projects.members("missing") });`,
      ),
      {
        lookups: {
          lookupUsers: reject,
          searchUsers: reject,
          getProject: reject,
          listProjectMembers: reject,
          getRoom: reject,
          listRoomParticipants: reject,
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/m"), /PROJECT_NOT_FOUND/);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("reads through the lookup service and keeps private rooms out of reach", async () => {
    const users = [
      { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, role: "USER" },
    ];
    const rooms: Record<string, object> = {
      d1: {
        id: "d1",
        kind: "PRIVATE",
        name: "private",
        archivedAt: null,
        pluginId: null,
        pluginRoomType: null,
        workspace: null,
      },
    };
    const calls: string[] = [];
    const reads = {
      user: {
        findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
          users.filter((row) => where.id.in.includes(row.id)),
      },
      room: {
        findUnique: async ({ where }: { where: { id: string } }) => rooms[where.id] ?? null,
      },
    };
    // Records every Prisma method the service reaches, so a write or an unexpected model fails the test.
    const prisma = new Proxy(reads, {
      get: (target, model: string) =>
        new Proxy(target[model as keyof typeof target], {
          get: (delegate, method: string) => {
            calls.push(`${model}.${method}`);
            return (delegate as Record<string, unknown>)[method];
          },
        }),
    });
    const LookupsService = loadLookupsService();
    const service = new LookupsService(prisma as never);

    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/users", handle: () => app.users.get(["u1", "missing"]) });
         app.routes.register({ method: "GET", path: "/dm", handle: () => app.rooms.get("d1") });
         app.routes.register({ method: "GET", path: "/dm-people", handle: () => app.rooms.participants("d1") });`,
      ),
      { lookups: service },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);

        assert.deepEqual(await call(routes, "/users"), [
          { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, bot: false },
        ]);
        assert.equal(await call(routes, "/dm"), null);
        await assert.rejects(() => call(routes, "/dm-people"), /ROOM_NOT_FOUND/);
        assert.deepEqual(calls, ["user.findMany", "room.findUnique", "room.findUnique"]);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("rejects a lookup in the worker before the gateway is configured", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/u", handle: () => app.users.get(["u1"]) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/u"), /not configured/);
      },
    );
  });

  it("returns a tagged result for a branded PluginHttpError and rejects other throws", async () => {
    await withPlugin(
      plugin(
        `const brand = Symbol.for("abinest.plugin-http-error");
         app.routes.register({ method: "GET", path: "/closed", handle: () => {
           const error = new Error("Poll is closed");
           error[brand] = true; error.status = 409; error.code = "POLL_CLOSED";
           throw error;
         } });
         app.routes.register({ method: "GET", path: "/boom", handle: () => { throw new Error("boom"); } });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(await call(routes, "/closed"), {
          pluginHttpError: { status: 409, code: "POLL_CLOSED", message: "Poll is closed" },
        });
        await assert.rejects(() => call(routes, "/boom"), /boom/);
      },
    );
  });

  it("rejects messages.send in the worker when the host send fails", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/s", handle: () => app.messages.send({ roomId: "r", body: "b" }) });`,
      ),
      {
        send: () => {
          throw new Error("room archived");
        },
      },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/s"), /room archived/);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("returns Date values intact and rejects non-cloneable results", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/date", handle: () => ({ at: new Date(0) }) });
         app.routes.register({ method: "GET", path: "/fn", handle: () => ({ f: () => 1 }) });
         ${PING_ROUTE}`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        const result = (await call(routes, "/date")) as { at: unknown };
        assert.ok(result.at instanceof Date);
        await assert.rejects(() => call(routes, "/fn"));
        assert.equal(host.isRunning("hello"), true);
        assert.deepEqual(await call(routes, "/ping"), { ok: true });
      },
    );
  });

  it("propagates a handler throw without stopping the plugin", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/boom", handle: () => { throw new Error("secret"); } });
         ${PING_ROUTE}`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/boom"), /secret/);
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("times out a route call with PLUGIN_TIMEOUT and keeps the worker", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/hang", handle: () => new Promise(() => {}) });
         ${PING_ROUTE}`,
      ),
      { config: { invokeTimeoutMs: 150 } },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(
          () => call(routes, "/hang"),
          (error: unknown) => (error as { code?: string }).code === "PLUGIN_TIMEOUT",
        );
        assert.equal(host.isRunning("hello"), true);
        assert.deepEqual(await call(routes, "/ping"), { ok: true });
      },
    );
  });

  it("does not terminate a worker that awaits slow I/O", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/slow", handle: async () => { await new Promise((r) => setTimeout(r, 400)); return { done: true }; } });`,
      ),
      { config: { invokeTimeoutMs: 2_000 } },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        assert.deepEqual(await call(routes, "/slow"), { done: true });
        assert.equal(host.isRunning("hello"), true);
      },
    );
  });

  it("terminates a worker whose event loop is blocked", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/spin", handle: () => { for (;;) {} } });
         ${PING_ROUTE}`,
      ),
      { config: { invokeTimeoutMs: 5_000 } },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        const spinning = call(routes, "/spin").catch((error: unknown) => error);
        await waitFor(() => !host.isRunning("hello"));
        assert.ok((await spinning) instanceof Error);
        assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
      },
    );
  });

  it("marks only the failing plugin not running when its handler calls process.exit", async () => {
    const other = await writePlugin(plugin(PING_ROUTE));
    try {
      await withPlugin(
        plugin(
          `app.routes.register({ method: "GET", path: "/exit", handle: () => { process.exit(1); } });`,
        ),
        {},
        async ({ host, routes, root }) => {
          await launchPlugin(host, "hello", root);
          await launchPlugin(host, "other", other.root);
          await assert.rejects(() => call(routes, "/exit"));
          await waitFor(() => !host.isRunning("hello"));
          assert.equal(routes.lookup("hello", "GET", "/exit"), undefined);
          assert.equal(host.isRunning("other"), true);
          assert.deepEqual(await call(routes, "/ping", "other"), { ok: true });
        },
      );
    } finally {
      await rm(other.parent, { recursive: true, force: true });
    }
  });

  it("does not restart a dead worker automatically", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/exit", handle: () => process.exit(1) });`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/exit"));
        await waitFor(() => !host.isRunning("hello"));
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
        assert.equal(host.isRunning("hello"), false);
      },
    );
  });

  it("terminates a worker that exceeds the heap limit", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/oom", handle: () => { const keep = []; for (;;) keep.push(new Array(1e5).fill(keep.length)); } });`,
      ),
      { config: { maxOldGenerationSizeMb: 32, invokeTimeoutMs: 10_000 } },
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/oom"));
        await waitFor(() => !host.isRunning("hello"), 10_000);
      },
    );
  });

  it("can start again after a failed run", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/exit", handle: () => process.exit(1) }); ${PING_ROUTE}`,
      ),
      {},
      async ({ host, routes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/exit"));
        await waitFor(() => !host.isRunning("hello"));
        await launchPlugin(host, "hello", root);
        assert.equal(host.isRunning("hello"), true);
        assert.deepEqual(await call(routes, "/ping"), { ok: true });
      },
    );
  });
});

describe("PluginHost room types", () => {
  const BOARD_TYPE = `app.rooms.registerType({ type: "board" });`;

  it("registers a room type and drops it on stop", async () => {
    await withPlugin(plugin(BOARD_TYPE), {}, async ({ host, roomTypes, root }) => {
      await launchPlugin(host, "hello", root);
      assert.deepEqual(roomTypes.list(), [{ pluginId: "hello", type: "board" }]);
      await host.stop("hello");
      assert.deepEqual(roomTypes.list(), []);
    });
  });

  for (const [name, startBody] of [
    ["an invalid type", `app.rooms.registerType({ type: "Board" });`],
    ["a duplicate type", `${BOARD_TYPE} ${BOARD_TYPE}`],
  ]) {
    it(`registers nothing when start declares ${name}`, async () => {
      await withPlugin(
        plugin(`${PING_ROUTE} ${startBody}`),
        {},
        async ({ host, routes, roomTypes, root }) => {
          assert.equal(await launchPlugin(host, "hello", root), false);
          assert.equal(host.isRunning("hello"), false);
          assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
          assert.deepEqual(roomTypes.list(), []);
        },
      );
    });
  }

  it("lets two plugins register the same type", async () => {
    const other = await writePlugin(plugin(BOARD_TYPE));
    try {
      await withPlugin(plugin(BOARD_TYPE), {}, async ({ host, roomTypes, root }) => {
        await launchPlugin(host, "hello", root);
        await launchPlugin(host, "other", other.root);
        assert.deepEqual(roomTypes.list(), [
          { pluginId: "hello", type: "board" },
          { pluginId: "other", type: "board" },
        ]);
      });
    } finally {
      await rm(other.parent, { recursive: true, force: true });
    }
  });

  it("rejects a room type registered after start has returned", async () => {
    await withPlugin(
      plugin(
        `app.routes.register({ method: "GET", path: "/late", handle: () => {
           app.rooms.registerType({ type: "board" });
         } });`,
      ),
      {},
      async ({ host, routes, roomTypes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/late"), /plugin is stopped/);
        assert.deepEqual(roomTypes.list(), []);
      },
    );
  });

  it("drops the room types of a worker that dies", async () => {
    await withPlugin(
      plugin(
        `${BOARD_TYPE} app.routes.register({ method: "GET", path: "/exit", handle: () => process.exit(1) });`,
      ),
      {},
      async ({ host, routes, roomTypes, root }) => {
        await launchPlugin(host, "hello", root);
        await assert.rejects(() => call(routes, "/exit"));
        await waitFor(() => !host.isRunning("hello"));
        assert.deepEqual(roomTypes.list(), []);
      },
    );
  });
});

describe("PluginHost command handlers", () => {
  it("runs a command handler in the worker", async () => {
    await withPlugin(
      plugin(`app.commands.register({ name: "hello", handle: (cmd) => ({ echoed: cmd.args }) });`),
      {},
      async ({ host, commands, root }) => {
        await launchPlugin(host, "hello", root);
        const command = commands.lookup("hello");
        assert.ok(command);
        assert.deepEqual(
          await command.handle({
            name: "hello",
            args: "world",
            roomId: "r",
            messageId: "m",
            userId: "u",
          }),
          { echoed: "world" },
        );
      },
    );
  });

  it("keeps running when a command handler rejects", async () => {
    await withPlugin(
      plugin(
        `app.commands.register({ name: "hello", handle: () => { throw new Error("nope"); } }); ${PING_ROUTE}`,
      ),
      {},
      async ({ host, commands, routes, root }) => {
        await launchPlugin(host, "hello", root);
        const command = commands.lookup("hello");
        assert.ok(command);
        await assert.rejects(
          async () =>
            command.handle({
              name: "hello",
              args: "",
              roomId: "r",
              messageId: "m",
              userId: "u",
            }),
          /nope/,
        );
        assert.deepEqual(await call(routes, "/ping"), { ok: true });
      },
    );
  });
});

describe("PluginHost deprecated calls", () => {
  const SEARCH = "0.4.0 Use `users.find`.";
  const GET = "0.5.0 Use `rooms.find`.";

  // No context function is deprecated, so the plugin sends the worker's event itself.
  function reporting(...calls: [name: string, guidance: string][]): string {
    const events = calls.map((args) => ({ t: "q", m: "deprecatedCall", a: args }));
    return `import { parentPort } from "node:worker_threads";
      ${plugin(`for (const event of ${JSON.stringify(events)}) { parentPort.postMessage(event); }`)}`;
  }

  function captureWarnings(host: PluginHost): string[] {
    const warnings: string[] = [];
    const logger = (host as unknown as { logger: { warn: (message: string) => void } }).logger;
    logger.warn = (message: string) => {
      warnings.push(message);
    };
    return warnings;
  }

  it("warns once per plugin and function, also across reloads", async () => {
    const source = reporting(
      ["users.search", SEARCH],
      ["users.search", SEARCH],
      ["rooms.get", GET],
    );
    await withPlugin(source, {}, async ({ host, root }) => {
      const warnings = captureWarnings(host);
      const expected = [
        "plugin hello calls the deprecated users.search: 0.4.0 Use `users.find`.",
        "plugin hello calls the deprecated rooms.get: 0.5.0 Use `rooms.find`.",
      ];
      assert.equal(await launchPlugin(host, "hello", root), true);
      assert.deepEqual(warnings, expected);

      await host.stop("hello");
      assert.equal(await launchPlugin(host, "hello", root), true);
      assert.deepEqual(warnings, expected);
    });
  });

  it("warns separately for each plugin", async () => {
    await withPlugin(reporting(["users.search", SEARCH]), {}, async ({ host, root }) => {
      const warnings = captureWarnings(host);
      assert.equal(await launchPlugin(host, "hello", root), true);
      assert.equal(await launchPlugin(host, "other", root), true);
      assert.deepEqual(warnings, [
        "plugin hello calls the deprecated users.search: 0.4.0 Use `users.find`.",
        "plugin other calls the deprecated users.search: 0.4.0 Use `users.find`.",
      ]);
    });
  });

  it("does not warn about supported functions", async () => {
    const source = plugin(
      `${PING_ROUTE} app.commands.register({ name: "hello", handle: () => null }); app.log.info("hi");`,
    );
    await withPlugin(source, {}, async ({ host, root }) => {
      const warnings = captureWarnings(host);
      assert.equal(await launchPlugin(host, "hello", root), true);
      assert.deepEqual(warnings, []);
    });
  });
});

describe("PluginHost discovery and launch", () => {
  async function writeFolder(
    pluginsDir: string,
    folder: string,
    manifest: Record<string, unknown> | null,
    entry = true,
  ): Promise<string> {
    const root = join(pluginsDir, folder);
    await mkdir(join(root, "dist"), { recursive: true });
    if (manifest) {
      await writeFile(join(root, "plugin.json"), JSON.stringify(manifest));
    }
    if (entry) {
      await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }));
      await writeFile(join(root, "dist/index.js"), plugin(PING_ROUTE));
    }
    return root;
  }

  async function withDir(run: (dir: string) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), "plugins-"));
    try {
      await run(dir);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  it("discovers valid folders and skips invalid or mismatched ones", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      });
      await writeFolder(dir, "mismatch", {
        id: "other",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      });
      await writeFolder(dir, "broken", { id: "broken" });
      await writeFolder(dir, "nomanifest", null);
      await writeFile(join(dir, "stray.txt"), "x");
      const { host } = createHost({ pluginsDir: dir });
      const found = await host.discover();
      assert.deepEqual(
        found.map((plugin) => plugin.pluginId),
        ["hello"],
      );
      assert.equal(found[0]?.root, join(dir, "hello"));
      assert.equal(found[0]?.manifest.version, "0.0.1");
    });
  });

  it("does not discover dot-folders such as install staging", async () => {
    await withDir(async (dir) => {
      const manifest = {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      };
      await writeFolder(dir, ".staging", manifest);
      await writeFolder(dir, join(".staging", "hello"), manifest);
      const { host } = createHost({ pluginsDir: dir });
      assert.deepEqual(await host.discover(), []);
    });
  });

  it("skips a manifest without engines or with an invalid range", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "noengines", { id: "noengines", version: "0.0.1" });
      await writeFolder(dir, "badrange", {
        id: "badrange",
        version: "0.0.1",
        engines: { abinest: "not a range" },
      });
      const { host } = createHost({ pluginsDir: dir });
      assert.deepEqual(await host.discover(), []);
      assert.equal(await host.find("noengines"), null);
    });
  });

  it("discovers a plugin whose valid engines the host does not satisfy, but does not launch it", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^99.0.0" },
      });
      const { host, routes } = createHost({ pluginsDir: dir });
      const found = await host.discover();
      assert.deepEqual(
        found.map((plugin) => plugin.pluginId),
        ["hello"],
      );
      assert.equal(await host.launch(found[0]), false);
      assert.equal(host.isRunning("hello"), false);
      assert.equal(routes.lookup("hello", "GET", "/ping"), undefined);
    });
  });

  it("discovers nothing when the plugins dir is unreadable", async () => {
    const { host } = createHost({ pluginsDir: "/nonexistent/plugins-dir" });
    assert.deepEqual(await host.discover(), []);
  });

  it("finds one plugin by id and rejects a mismatched manifest", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.2",
        engines: { abinest: "^0.2.0" },
      });
      await writeFolder(dir, "mismatch", {
        id: "other",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      });
      const { host } = createHost({ pluginsDir: dir });
      assert.equal((await host.find("hello"))?.manifest.version, "0.0.2");
      assert.equal(await host.find("mismatch"), null);
      assert.equal(await host.find("missing"), null);
    });
  });

  it("launches without creating a schema when storage is omitted", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      });
      const { host, routes, sql } = createHost({ pluginsDir: dir });
      const found = await host.discover();
      try {
        assert.equal(await host.launch(found[0]), true);
        assert.deepEqual(sql, []);
        assert.ok(routes.lookup("hello", "GET", "/ping"));
      } finally {
        await host.stop("hello");
      }
    });
  });

  it("creates the schema then starts with a scoped url and migrate true when storage is true", async () => {
    await withDir(async (dir) => {
      const root = await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
        storage: true,
      });
      await writeFile(
        join(root, "dist/index.js"),
        plugin(
          `app.routes.register({ method: "GET", path: "/db", handle: () => ({ ...app.db }) });`,
        ),
      );
      const { host, routes, sql } = createHost({ pluginsDir: dir });
      try {
        const found = await host.discover();
        assert.equal(await host.launch(found[0]), true);
        assert.deepEqual(sql, ['CREATE SCHEMA IF NOT EXISTS "p_hello"']);
        assert.deepEqual(await call(routes, "/db"), {
          schema: "p_hello",
          url: "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=p_hello",
          migrate: true,
        });
      } finally {
        await host.stop("hello");
      }
    });
  });

  it("creates the schema but passes migrate false when launched with migrate false", async () => {
    await withDir(async (dir) => {
      const root = await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
        storage: true,
      });
      await writeFile(
        join(root, "dist/index.js"),
        plugin(
          `app.routes.register({ method: "GET", path: "/db", handle: () => ({ ...app.db }) });`,
        ),
      );
      const { host, routes, sql } = createHost({ pluginsDir: dir });
      try {
        const found = await host.discover();
        assert.equal(await host.launch(found[0], { migrate: false }), true);
        assert.deepEqual(sql, ['CREATE SCHEMA IF NOT EXISTS "p_hello"']);
        assert.deepEqual(await call(routes, "/db"), {
          schema: "p_hello",
          url: "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=p_hello",
          migrate: false,
        });
      } finally {
        await host.stop("hello");
      }
    });
  });

  it("does not start when creating the schema fails", async () => {
    await withDir(async (dir) => {
      await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
        storage: true,
      });
      const { host } = createHost({ pluginsDir: dir, failSchema: true });
      const found = await host.discover();
      assert.equal(await host.launch(found[0]), false);
      assert.equal(host.isRunning("hello"), false);
    });
  });

  it("does not create a schema when dist/index.js is missing", async () => {
    await withDir(async (dir) => {
      await writeFolder(
        dir,
        "hello",
        {
          id: "hello",
          version: "0.0.1",
          engines: { abinest: "^0.2.0" },
          storage: true,
        },
        false,
      );
      const { host, sql } = createHost({ pluginsDir: dir });
      const found = await host.discover();
      assert.equal(await host.launch(found[0]), false);
      assert.deepEqual(sql, []);
      assert.equal(host.isRunning("hello"), false);
    });
  });

  it("returns false and never throws when the plugin start fails", async () => {
    await withDir(async (dir) => {
      const root = await writeFolder(dir, "hello", {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
      });
      await writeFile(join(root, "dist/index.js"), plugin(`throw new Error("boom");`));
      const { host } = createHost({ pluginsDir: dir });
      const found = await host.discover();
      assert.equal(await host.launch(found[0]), false);
      assert.equal(host.isRunning("hello"), false);
    });
  });

  describe("engines check", () => {
    type Engines = { abinest: string } | { core: string; sdk: string };

    async function launchWith(
      engines: Engines,
      versions: PluginHostVersions,
      options: { storage?: boolean; beforeStart?: () => Promise<boolean>; entry?: boolean } = {},
    ) {
      const dir = await mkdtemp(join(tmpdir(), "plugins-"));
      await writeFolder(
        dir,
        "hello",
        { id: "hello", version: "0.0.1", engines, storage: options.storage },
        options.entry ?? true,
      );
      const created = createHost({ pluginsDir: dir, versions });
      const errors = captureErrors(created.host);
      const found = await created.host.find("hello");
      assert.ok(found);
      const started = await created.host.launch(found, { beforeStart: options.beforeStart });
      return {
        ...created,
        found,
        started,
        errors,
        cleanup: async () => {
          await created.host.stop("hello");
          await rm(dir, { recursive: true, force: true });
        },
      };
    }

    function captureErrors(host: PluginHost): string[] {
      const errors: string[] = [];
      const logger = (host as unknown as { logger: { error: (message: string) => void } }).logger;
      logger.error = (message: string) => {
        errors.push(message);
      };
      return errors;
    }

    const RELEASE = { abinest: "0.3.0" };
    const CARET = { abinest: "^0.2.0" };
    const NEWER = { abinest: ">=0.4.0" };

    const launches: {
      title: string;
      engines: Engines;
      versions?: PluginHostVersions;
      error: string | null;
    }[] = [
      { title: "starts a caret range on a later minor", engines: CARET, error: null },
      {
        title: "starts a manifest with the deprecated keys by its core range",
        engines: { core: "^0.2.0", sdk: "^0.2.0" },
        error: null,
      },
      {
        title: "starts when only the deprecated engines.sdk is newer than the host",
        engines: { core: ">=0.2.0", sdk: ">=0.4.0" },
        error: null,
      },
      {
        title: "starts when only the deprecated engines.sdk is below the minimum supported version",
        engines: { core: ">=0.2.0", sdk: "*" },
        error: null,
      },
      {
        title: "rejects engines.abinest below the minimum supported version",
        engines: { abinest: "^0.1.0" },
        error: "engines.abinest ^0.1.0 is below the minimum supported version 0.2.0",
      },
      {
        title: "rejects engines.core below the minimum supported version",
        engines: { core: "^0.1.0", sdk: "^0.2.0" },
        error: "engines.core ^0.1.0 is below the minimum supported version 0.2.0",
      },
      {
        title: "rejects engines.abinest newer than the host",
        engines: NEWER,
        error: "engines.abinest >=0.4.0 needs abinest 0.4.0 or newer, host is 0.3.0",
      },
      {
        title: "rejects engines.core newer than the host",
        engines: { core: ">=0.4.0", sdk: "^0.2.0" },
        error: "engines.core >=0.4.0 needs abinest 0.4.0 or newer, host is 0.3.0",
      },
      {
        title: "logs one error when both deprecated ranges would be rejected",
        engines: { core: "*", sdk: ">=0.4.0" },
        error: "engines.core * is below the minimum supported version 0.2.0",
      },
      {
        title: "compares a prerelease host by its release part",
        engines: { abinest: ">=0.3.0" },
        versions: { abinest: "0.3.0-rc.1" },
        error: null,
      },
      {
        title: "checks a host that reports 0.0.0",
        engines: CARET,
        versions: { abinest: "0.0.0" },
        error: "engines.abinest ^0.2.0 needs abinest 0.2.0 or newer, host is 0.0.0",
      },
      {
        title: "discovers a wildcard manifest but does not start it",
        engines: { abinest: "*" },
        error: "engines.abinest * is below the minimum supported version 0.2.0",
      },
    ];

    for (const { title, engines, versions = RELEASE, error } of launches) {
      it(title, async () => {
        const run = await launchWith(engines, versions);
        try {
          assert.equal(run.started, error === null);
          assert.equal(run.host.isRunning("hello"), error === null);
          assert.deepEqual(
            run.errors,
            error === null ? [] : [`plugin hello not started: ${error}`],
          );
        } finally {
          await run.cleanup();
        }
      });
    }

    it("follows the engines range of the manifest across reloads", async () => {
      await withDir(async (dir) => {
        const manifest = { id: "hello", version: "0.0.1" };
        const { host } = createHost({ pluginsDir: dir });
        captureErrors(host);
        const reload = async (engines: Engines) => {
          await host.stop("hello");
          await writeFolder(dir, "hello", { ...manifest, engines });
          const found = await host.find("hello");
          assert.ok(found);
          return host.launch(found);
        };
        try {
          assert.equal(await reload(CARET), true);
          assert.equal(await reload(NEWER), false);
          assert.equal(host.isRunning("hello"), false);
          assert.equal(await reload(CARET), true);
        } finally {
          await host.stop("hello");
        }
      });
    });

    describe("deprecated engines keys", () => {
      const warning =
        "plugin hello declares the deprecated engines.core and engines.sdk: replace them with engines.abinest";

      async function launching(
        engines: Engines,
        run: (context: {
          host: PluginHost;
          launch: () => Promise<boolean>;
          warnings: string[];
          errors: string[];
        }) => Promise<void>,
      ): Promise<void> {
        await withDir(async (dir) => {
          await writeFolder(dir, "hello", { id: "hello", version: "0.0.1", engines });
          const { host } = createHost({ pluginsDir: dir });
          const errors = captureErrors(host);
          const warnings: string[] = [];
          const logger = (host as unknown as { logger: { warn: (message: string) => void } })
            .logger;
          logger.warn = (message: string) => {
            warnings.push(message);
          };
          const launch = async () => {
            const [found] = await host.discover();
            return host.launch(found);
          };
          try {
            await run({ host, launch, warnings, errors });
          } finally {
            await host.stop("hello");
          }
        });
      }

      it("warns once when it launches a plugin with the old keys", async () => {
        await launching({ core: "^0.2.0", sdk: "^0.2.0" }, async ({ host, launch, warnings }) => {
          assert.equal(await launch(), true);
          assert.equal(host.isRunning("hello"), true);
          assert.deepEqual(warnings, [warning]);
        });
      });

      it("does not repeat the warning across reloads", async () => {
        await launching({ core: "^0.2.0", sdk: "^0.2.0" }, async ({ host, launch, warnings }) => {
          assert.equal(await launch(), true);
          for (let reload = 0; reload < 2; reload += 1) {
            await host.stop("hello");
            assert.equal(await launch(), true);
          }
          assert.deepEqual(warnings, [warning]);
        });
      });

      it("warns once for a plugin the engines check rejects", async () => {
        await launching({ core: "^0.1.0", sdk: "^0.2.0" }, async ({ launch, warnings, errors }) => {
          assert.equal(await launch(), false);
          assert.deepEqual(warnings, [warning]);
          assert.deepEqual(errors, [
            "plugin hello not started: engines.core ^0.1.0 is below the minimum supported version 0.2.0",
          ]);
          assert.equal(await launch(), false);
          assert.deepEqual(warnings, [warning]);
        });
      });

      it("does not warn about engines.abinest", async () => {
        await launching(CARET, async ({ launch, warnings }) => {
          assert.equal(await launch(), true);
          assert.deepEqual(warnings, []);
        });
      });
    });

    it("creates no schema for an incompatible storage plugin", async () => {
      const run = await launchWith(NEWER, RELEASE, { storage: true });
      try {
        assert.equal(run.started, false);
        assert.deepEqual(run.sql, []);
      } finally {
        await run.cleanup();
      }
    });

    it("does not call beforeStart when engines are unsatisfied", async () => {
      let called = false;
      const run = await launchWith(NEWER, RELEASE, {
        beforeStart: async () => {
          called = true;
          return true;
        },
      });
      try {
        assert.equal(run.started, false);
        assert.equal(called, false);
      } finally {
        await run.cleanup();
      }
    });

    it("calls beforeStart before the entry check and aborts when it returns false", async () => {
      let called = false;
      const run = await launchWith(CARET, RELEASE, {
        storage: true,
        entry: false,
        beforeStart: async () => {
          called = true;
          return false;
        },
      });
      try {
        assert.equal(run.started, false);
        assert.equal(called, true);
        assert.deepEqual(run.sql, []);
        assert.deepEqual(run.errors, []);
      } finally {
        await run.cleanup();
      }
    });
  });
});
