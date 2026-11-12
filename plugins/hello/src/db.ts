import { type PluginDb } from "@app/plugin-sdk-server";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./generated/prisma/client.js";

export function createHelloPrisma(db: PluginDb): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: db.url }, { schema: db.schema }),
  });
}
