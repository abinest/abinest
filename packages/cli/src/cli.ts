import { resolve } from "node:path";

import {
  buildPlugin,
  createOnlyMigration,
  PluginBuildError,
  runPrismaCli,
  watchPlugin,
  type PrismaCliRunner,
} from "./build.js";
import { createRealIo } from "./create-io.js";
import { runCreate, type CreateIo } from "./create.js";
import { createBundlerLogger, type BundlerLogger } from "./log.js";
import { packPlugin } from "./pack.js";

export const ABINEST_USAGE =
  "usage: abinest build|watch|pack [--out <dir>]|migrate --create-only --name <name>\n" +
  "       abinest create <id|.> [--dir <path>] [--ref <ref>]\n";

export async function runAbinest(
  command: string | undefined,
  cwd: string,
  stderr: { write(chunk: string): void },
  log?: BundlerLogger,
  args: string[] = [],
  run: PrismaCliRunner = runPrismaCli,
  createIo?: CreateIo,
): Promise<number> {
  if (command === "create") {
    return runCreate(args, cwd, createIo ?? createRealIo(stderr));
  }
  if (command !== "build" && command !== "watch" && command !== "pack" && command !== "migrate") {
    stderr.write(ABINEST_USAGE);
    return 1;
  }

  const logger = log ?? createBundlerLogger();

  try {
    if (command === "migrate") {
      const name = migrateCreateOnlyName(args);
      if (!name) {
        stderr.write(ABINEST_USAGE);
        return 1;
      }
      await createOnlyMigration(cwd, name, run);
      return 0;
    }
    if (command === "pack") {
      const outDir = packOutDir(args);
      if (outDir === null) {
        stderr.write(ABINEST_USAGE);
        return 1;
      }
      await packPlugin(cwd, { outDir: outDir && resolve(cwd, outDir) }, logger);
      return 0;
    }
    if (command === "build") {
      await buildPlugin(cwd, logger);
      return 0;
    }
    const context = await watchPlugin(cwd, logger);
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

/** `undefined` without `--out`, `null` when `--out` has no value. */
function packOutDir(args: string[]): string | undefined | null {
  const index = args.indexOf("--out");
  if (index < 0) {
    return undefined;
  }
  const value = args[index + 1];
  return value && !value.startsWith("-") ? value : null;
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
