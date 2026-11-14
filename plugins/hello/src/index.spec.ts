import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  type PluginAppCtx,
  type PluginCommand,
  type PluginRoute,
} from "@abinest/plugin-sdk-server";

import { createHelloPlugin, type HelloPrisma } from "./plugin.ts";

function mockPrisma(): HelloPrisma & {
  created: unknown[];
  findManyCalls: unknown[];
  createImpl: (args: {
    data: { roomId: string; messageId: string; userId: string; args: string };
  }) => Promise<unknown>;
} {
  const created: unknown[] = [];
  const findManyCalls: unknown[] = [];
  const client = {
    created,
    findManyCalls,
    createImpl: async (args: {
      data: { roomId: string; messageId: string; userId: string; args: string };
    }) => {
      created.push(args.data);
      return args.data;
    },
    helloCall: {
      create: async (args: {
        data: { roomId: string; messageId: string; userId: string; args: string };
      }) => client.createImpl(args),
      findMany: async (args: unknown) => {
        findManyCalls.push(args);
        return [];
      },
    },
    async $disconnect() {
      return;
    },
  };
  return client;
}

async function startPlugin(prisma: HelloPrisma) {
  const sends: { roomId: string; body: string }[] = [];
  const routes: PluginRoute[] = [];
  const commands: PluginCommand[] = [];
  const plugin = createHelloPlugin(() => prisma);
  const app: PluginAppCtx = {
    pluginId: "hello",
    version: "0.0.1",
    root: "/plugins/hello",
    db: {
      url: "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=plugin_hello",
      schema: "plugin_hello",
      migrate: false,
    },
    log: {
      info() {
        return;
      },
      warn() {
        return;
      },
      error() {
        return;
      },
    },
    routes: {
      register(route) {
        routes.push(route);
      },
    },
    commands: {
      register(command) {
        commands.push(command);
      },
    },
    messages: {
      send(input) {
        sends.push(input);
        return input;
      },
    },
  };
  await plugin.start(app);
  return { plugin, routes, commands, sends };
}

describe("hello plugin", () => {
  it("persists a hello call before sending", async () => {
    const prisma = mockPrisma();
    const { commands, sends } = await startPlugin(prisma);
    const hello = commands.find((command) => command.name === "hello");
    assert.ok(hello);
    await hello.handle({
      name: "hello",
      args: "there",
      roomId: "room-1",
      messageId: "msg-1",
      userId: "user-1",
    });
    assert.deepEqual(prisma.created, [
      { roomId: "room-1", messageId: "msg-1", userId: "user-1", args: "there" },
    ]);
    assert.deepEqual(sends, [{ roomId: "room-1", body: "Hello, @everyone" }]);
  });

  it("stores empty args", async () => {
    const prisma = mockPrisma();
    const { commands } = await startPlugin(prisma);
    const hello = commands.find((command) => command.name === "hello");
    assert.ok(hello);
    await hello.handle({
      name: "hello",
      args: "",
      roomId: "room-1",
      messageId: "msg-1",
      userId: "user-1",
    });
    assert.deepEqual(prisma.created, [
      { roomId: "room-1", messageId: "msg-1", userId: "user-1", args: "" },
    ]);
  });

  it("does not send when create rejects", async () => {
    const prisma = mockPrisma();
    prisma.createImpl = async () => {
      throw new Error("db down");
    };
    const { commands, sends } = await startPlugin(prisma);
    const hello = commands.find((command) => command.name === "hello");
    assert.ok(hello);
    await assert.rejects(async () => {
      await hello.handle({
        name: "hello",
        args: "",
        roomId: "room-1",
        messageId: "msg-1",
        userId: "user-1",
      });
    }, /db down/);
    assert.deepEqual(sends, []);
  });

  it("lists at most 50 calls newest first", async () => {
    const prisma = mockPrisma();
    const createdAt = new Date("2026-11-12T00:00:00.000Z");
    prisma.helloCall.findMany = async (args) => {
      prisma.findManyCalls.push(args);
      return [
        {
          id: "c1",
          roomId: "room-1",
          messageId: "msg-1",
          userId: "user-1",
          args: "",
          createdAt,
        },
      ];
    };
    const { routes } = await startPlugin(prisma);
    const calls = routes.find((route) => route.method === "GET" && route.path === "/calls");
    assert.ok(calls);
    const result = await calls.handle({
      auth: { user: { userId: "user-1", email: "ada@example.com", role: "USER" } },
      query: {},
      body: {},
    });
    assert.deepEqual(result, {
      data: [
        {
          id: "c1",
          roomId: "room-1",
          messageId: "msg-1",
          userId: "user-1",
          args: "",
          createdAt,
        },
      ],
    });
    assert.deepEqual(prisma.findManyCalls, [
      {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          roomId: true,
          messageId: true,
          userId: true,
          args: true,
          createdAt: true,
        },
      },
    ]);
  });

  it("filters calls by roomId", async () => {
    const prisma = mockPrisma();
    const { routes } = await startPlugin(prisma);
    const calls = routes.find((route) => route.method === "GET" && route.path === "/calls");
    assert.ok(calls);
    await calls.handle({
      auth: { user: { userId: "user-1", email: "ada@example.com", role: "USER" } },
      query: { roomId: "room-a" },
      body: {},
    });
    assert.deepEqual((prisma.findManyCalls[0] as { where?: unknown }).where, { roomId: "room-a" });
  });

  it("throws on an invalid roomId", async () => {
    const prisma = mockPrisma();
    const { routes } = await startPlugin(prisma);
    const calls = routes.find((route) => route.method === "GET" && route.path === "/calls");
    assert.ok(calls);
    for (const roomId of ["", ["a", "b"], "x".repeat(65)]) {
      await assert.rejects(async () =>
        calls.handle({
          auth: { user: { userId: "user-1", email: "ada@example.com", role: "USER" } },
          query: { roomId },
          body: {},
        }),
      );
    }
    assert.equal(prisma.findManyCalls.length, 0);
  });
});
