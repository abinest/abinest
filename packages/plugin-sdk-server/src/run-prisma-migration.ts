import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { type PluginAppCtx } from "./types.js";

const execFileAsync = promisify(execFile);

export type PrismaMigrateRunner = (
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
) => Promise<void>;

export async function runPrismaCliMigrate(
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await execFileAsync("prisma", args, { cwd, env });
}

/** Apply pending plugin migrations when `app.db.migrate` is true. No-ops on hot reload. */
export async function runPrismaMigration(
  app: Pick<PluginAppCtx, "root" | "db">,
  run: PrismaMigrateRunner = runPrismaCliMigrate,
): Promise<void> {
  if (!app.db.migrate) {
    return;
  }
  await run(["migrate", "deploy", "--config", "prisma.config.ts"], app.root, {
    ...process.env,
    DATABASE_URL: app.db.url,
  });
}
