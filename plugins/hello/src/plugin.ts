import { definePlugin, runPrismaMigration, type PluginDb } from "@abinest/plugin-sdk-server";

import { callsQuerySchema, type CallsResponse, type HelloCall } from "./contract.ts";

import type { PrismaClient } from "./generated/prisma/client.js";

export type HelloCallRecord = HelloCall;

export function createHelloPlugin(createPrisma: (db: PluginDb) => PrismaClient) {
  let prisma: PrismaClient | undefined;

  return definePlugin({
    async start(app) {
      await runPrismaMigration(app);
      prisma = createPrisma(app.db);

      app.routes.register({
        method: "GET",
        path: "/ping",
        auth: "session",
        handle: (req) => {
          const user = req.auth.user;
          if (!user) {
            throw new Error("session route missing user");
          }
          app.log.info(`[PING]: ping from ${user.userId}`);
          return { userId: user.userId };
        },
      });

      app.routes.register({
        method: "GET",
        path: "/calls",
        auth: "session",
        handle: async (req) => {
          const client = prisma;
          if (!client) {
            throw new Error("hello prisma is not started");
          }
          // A throw is the only way a handler can fail; the host answers 500.
          const { roomId } = callsQuerySchema.parse(req.query);
          const data = await client.helloCall.findMany({
            ...(roomId === undefined ? {} : { where: { roomId } }),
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
          });
          const response: CallsResponse = { data };
          return response;
        },
      });

      app.commands.register({
        name: "hello",
        handle: async (cmd) => {
          const client = prisma;
          if (!client) {
            throw new Error("hello prisma is not started");
          }
          app.log.info(`[HELLO]: hello from ${cmd.userId}`);
          await client.helloCall.create({
            data: {
              roomId: cmd.roomId,
              messageId: cmd.messageId,
              userId: cmd.userId,
              args: cmd.args,
            },
          });
          return app.messages.send({ roomId: cmd.roomId, body: "Hello, @everyone" });
        },
      });
    },
    async stop() {
      await prisma?.$disconnect();
      prisma = undefined;
    },
  });
}
