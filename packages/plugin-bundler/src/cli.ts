import { buildPlugin, PluginBuildError, watchPlugin } from "./build.js";
import { createBundlerLogger, type BundlerLogger } from "./log.js";

export const ABITRACK_USAGE = "usage: abitrack build|watch\n";

export async function runAbitrack(
  command: string | undefined,
  cwd: string,
  stderr: { write(chunk: string): void },
  log?: BundlerLogger,
): Promise<number> {
  if (command !== "build" && command !== "watch") {
    stderr.write(ABITRACK_USAGE);
    return 1;
  }

  const logger = log ?? createBundlerLogger();

  try {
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
