import { definePlugin, runPrismaMigration, type PluginDb } from "@abinest/plugin-sdk-server";

import type { PrismaClient } from "./generated/prisma/client.js";

export interface HelloCallRecord {
  id: string;
  roomId: string;
  messageId: string;
  userId: string;
  args: string;
  createdAt: Date;
}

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
        handle: async () => {
          const client = prisma;
          if (!client) {
            throw new Error("hello prisma is not started");
          }
          const data = await client.helloCall.findMany({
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
          return { data };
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
