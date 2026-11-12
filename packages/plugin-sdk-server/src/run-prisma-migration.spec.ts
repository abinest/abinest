import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runPrismaMigration } from "./run-prisma-migration.js";

const app = {
  root: "/plugins/hello",
  db: {
    url: "postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=plugin_hello",
    schema: "plugin_hello",
    migrate: true,
  },
};

describe("runPrismaMigration", () => {
  it("no-ops when migrate is false", async () => {
    const ran: unknown[] = [];
    await runPrismaMigration({ ...app, db: { ...app.db, migrate: false } }, async (...args) => {
      ran.push(args);
    });
    assert.deepEqual(ran, []);
  });

  it("runs prisma migrate deploy in the plugin root with the scoped url", async () => {
    const ran: { args: string[]; cwd: string; env: NodeJS.ProcessEnv }[] = [];
    await runPrismaMigration(app, async (args, cwd, env) => {
      ran.push({ args, cwd, env });
    });
    const first = ran[0];
    assert.ok(first);
    assert.deepEqual(first.args, ["migrate", "deploy", "--config", "prisma.config.ts"]);
    assert.equal(first.cwd, "/plugins/hello");
    assert.equal(first.env.DATABASE_URL, app.db.url);
  });
});
