import { type PluginAppCtx } from "./types.js";
export type PrismaMigrateRunner = (args: string[], cwd: string, env: NodeJS.ProcessEnv) => Promise<void>;
export declare function runPrismaCliMigrate(args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<void>;
/** Apply pending plugin migrations when `app.db.migrate` is true. No-ops on hot reload. */
export declare function runPrismaMigration(app: Pick<PluginAppCtx, "root" | "db">, run?: PrismaMigrateRunner): Promise<void>;
