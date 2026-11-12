import {
  buildPlugin,
  createOnlyMigration,
  PluginBuildError,
  runPrismaCli,
  watchPlugin,
  type PrismaCliRunner,
} from "./build.js";
import { createBundlerLogger, type BundlerLogger } from "./log.js";

export const ABITRACK_USAGE = "usage: abitrack build|watch|migrate --create-only --name <name>\n";

export async function runAbitrack(
  command: string | undefined,
  cwd: string,
  stderr: { write(chunk: string): void },
  log?: BundlerLogger,
  args: string[] = [],
  run: PrismaCliRunner = runPrismaCli,
): Promise<number> {
  if (command !== "build" && command !== "watch" && command !== "migrate") {
    stderr.write(ABITRACK_USAGE);
    return 1;
  }

  const logger = log ?? createBundlerLogger();

  try {
    if (command === "migrate") {
      const name = migrateCreateOnlyName(args);
      if (!name) {
        stderr.write(ABITRACK_USAGE);
        return 1;
      }
      await createOnlyMigration(cwd, name, run);
      return 0;
    }
    if (command === "build") {
      await buildPlugin(cwd, logger, run);
      return 0;
    }
    const context = await watchPlugin(cwd, logger, run);
    await new Promise<void>((resolve) => {
      const shutdown = (): void => {
        logger.info("stopped watching");
        void context.dispose().finally(resolve);
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(message);
    if (!(error instanceof PluginBuildError) && error instanceof Error && error.stack) {
      stderr.write(`${error.stack}\n`);
    }
    return 1;
  }
}

function migrateCreateOnlyName(args: string[]): string | undefined {
  if (!args.includes("--create-only")) {
    return undefined;
  }
  const nameIndex = args.indexOf("--name");
  if (nameIndex < 0) {
    return undefined;
  }
  const name = args[nameIndex + 1];
  return name && !name.startsWith("-") ? name : undefined;
}
